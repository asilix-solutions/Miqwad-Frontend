import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import { AppError } from "@shared/types/api";
import { storage, StorageKeys } from "./storage";
import { collectErrorKeys } from "./errorKeys";

/**
 * Axios instance + interceptors.
 *
 *  Request flow:
 *   1. Attach Authorization: Bearer <accessToken> if present.
 *   2. Attach Accept-Language from current i18n preference.
 *
 *  Response flow:
 *   1. On 401 without a message (missing/expired token): try to refresh once,
 *      retry the original request, otherwise sign out. A 401 that carries a
 *      message is a refusal of that one request and keeps the session.
 *   2. On failure: normalise into AppError so callers always
 *      receive a predictable shape.
 *
 *  The refresh endpoint is decoupled (no interceptor recursion).
 */

// Fallback is the relative "/api" (matching the Vite dev proxy), NOT the
// absolute backend URL. An absolute http:// fallback would bypass the proxy
// entirely, hit the backend directly, and get 307-redirected to https by the
// backend — which the browser then blocks as a cross-origin redirect with no
// CORS headers. A missing env var must therefore degrade safely through the
// proxy, not around it. See vite.config.ts for the proxy target.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api";

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20_000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

/**
 * Bare axios used only by the refresh call to avoid recursive interception.
 */
const refreshClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20_000,
  headers: { "Content-Type": "application/json" },
});

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

// ---- Request interceptor ---------------------------------------------------
apiClient.interceptors.request.use((config) => {
  const token = storage.get<string>(StorageKeys.accessToken);
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  const lang = storage.get<string>(StorageKeys.language) ?? "ar";
  config.headers.set("Accept-Language", lang);
  return config;
});

// ---- Refresh-token coordination -------------------------------------------
// Multiple concurrent 401s share the same refresh attempt.
let refreshInflight: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (refreshInflight) return refreshInflight;

  refreshInflight = (async () => {
    const refreshToken = storage.get<string>(StorageKeys.refreshToken);
    if (!refreshToken) throw new AppError("Missing refresh token", "AUTH_REFRESH_MISSING", 401);

    const { data } = await refreshClient.post<{ accessToken: string; refreshToken: string }>(
      "/auth/refresh-token",
      { refreshToken },
    );
    storage.set(StorageKeys.accessToken, data.accessToken);
    storage.set(StorageKeys.refreshToken, data.refreshToken);
    return data.accessToken;
  })();

  try {
    return await refreshInflight;
  } finally {
    refreshInflight = null;
  }
}

// ---- Response interceptor --------------------------------------------------
/**
 * Backend rule (docs "The two kinds of 401"): an empty body means the token is
 * missing, invalid or expired; a JSON body with `message` means the token is
 * fine and only this request was refused, e.g. an item of another user.
 */
async function isRefusalWithMessage(body: unknown): Promise<boolean> {
  let payload = body;
  if (payload instanceof Blob) {
    // File downloads (`responseType: "blob"`) receive the JSON error as a Blob.
    try {
      payload = JSON.parse(await payload.text());
    } catch {
      return false;
    }
  }
  const message = (payload as { message?: unknown } | null | undefined)?.message;
  return typeof message === "string" && message.trim() !== "";
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ code?: string; message?: string; fields?: Record<string, string[]> }>) => {
    const original = error.config as RetriableConfig | undefined;
    const status = error.response?.status;

    // Expired session → try to refresh once, then retry original request.
    if (
      status === 401 &&
      original &&
      !original._retry &&
      !original.url?.includes("/auth/") &&
      !(await isRefusalWithMessage(error.response?.data))
    ) {
      original._retry = true;

      // Backend gap: the real API has no /auth/refresh-token endpoint yet
      // (single ~60min access token, no refresh). Without a stored
      // refreshToken there is nothing to attempt — skip straight to
      // clearing the session instead of calling an endpoint that doesn't
      // exist. Remove this guard once refresh is added for providers/admins.
      const refreshToken = storage.get<string>(StorageKeys.refreshToken);
      if (!refreshToken) {
        storage.clearAuth();
        if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
          window.location.assign("/login");
        }
        return Promise.reject(normaliseError(error));
      }

      try {
        const newToken = await refreshAccessToken();
        original.headers.set?.("Authorization", `Bearer ${newToken}`);
        return apiClient(original);
      } catch (refreshError) {
        storage.clearAuth();
        // Hard redirect: cheaper than wiring router into HTTP layer.
        if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
          window.location.assign("/login");
        }
        return Promise.reject(normaliseError(refreshError));
      }
    }

    return Promise.reject(normaliseError(error));
  },
);

/**
 * Convert axios / network errors into a stable AppError.
 * Anything thrown from API calls in the app will be an AppError.
 */
function normaliseError(error: unknown): AppError {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as
      | {
          code?: string;
          message?: string;
          fields?: Record<string, string[]>;
          errors?: unknown;
        }
      | undefined;
    const message = payload?.message || error.message || "حدث خطأ غير متوقع";
    const code = payload?.code || error.code || "NETWORK_ERROR";
    // Backend validation envelope: `errors` is a flat array of already-
    // localised strings (no field keys). Keep it only when it is exactly that.
    const errors =
      Array.isArray(payload?.errors) && payload.errors.every((e) => typeof e === "string")
        ? (payload.errors as string[])
        : undefined;
    return new AppError(
      message,
      code,
      error.response?.status,
      payload?.fields,
      errors,
      collectErrorKeys(payload),
    );
  }
  if (error instanceof AppError) return error;
  if (error instanceof Error) return new AppError(error.message);
  return new AppError("حدث خطأ غير متوقع");
}
