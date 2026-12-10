import { apiClient, rootApiClient } from "@shared/lib/axios";
import { adaptLoginResponse, unwrapEnvelope, unwrapEnvelopeMessage } from "./auth.adapter";
import { GENERIC_REGISTER_ROLE } from "../register/providerRole";
import { toBackendPhone } from "../lib/phone";
import { normalizeIban } from "../register/dealer/dealerRegisterFormat";
import type {
  ForgotPasswordRequest,
  LoginRequest,
  LoginResponse,
  MessageResponse,
  PhoneLoginRequest,
  PhoneVerifyRequest,
  RegisterDealerPayload,
  RegisterProviderPayload,
  RegisterProviderResponse,
  ResetPasswordRequest,
  UpdateProfileRequest,
  User,
  VerifyEmailOtpRequest,
} from "../types";

/**
 * Thin transport layer for phone-login/register/auth + /users/me endpoints.
 * Real, confirmed-live endpoints: POST /phone/login, POST
 * /api/auth/phone/verify, POST /auth/register, POST /auth/login, POST
 * /auth/refresh-token, POST /auth/logout, GET /users/me, PUT /users/me.
 *
 * Endpoints not yet confirmed live are intercepted by the mock layer (see
 * `@shared/mocks`) so the UI is fully exercisable.
 */

/** Shared adapter for both register endpoints' enveloped success body. */
function adaptRegisterResponse(data: unknown): RegisterProviderResponse {
  const result = unwrapEnvelope<{ id: string | number; fullName: string; email: string; userRole: number }>(
    data,
  );
  return {
    id: String(result.id),
    fullName: result.fullName,
    email: result.email,
    userRole: result.userRole,
    message: unwrapEnvelopeMessage(data),
  };
}

export const authApi = {
  // REAL CONTRACT (confirmed live via Swagger, tag "Auth"): POST /phone/login
  // — note this path is NOT under `/api` (a confirmed backend
  // inconsistency), hence `rootApiClient` instead of `apiClient`. Body:
  // `{ phoneNumber }` (PhoneLoginRequestDto). Response is enveloped
  // `{ success, message, data: null, errors }` (OtpResponseDtoApiResponse)
  // — no verificationId, no resendAfter; the frontend times its own resend
  // window (see `usePhoneLoginMutation`).
  phoneLogin: async (payload: PhoneLoginRequest): Promise<MessageResponse> => {
    const { data } = await rootApiClient.post<unknown>("/phone/login", {
      phoneNumber: toBackendPhone(payload.phoneNumber),
    });
    return { message: unwrapEnvelopeMessage(data) };
  },

  // REAL CONTRACT (confirmed live via Swagger, tag "Auth"): POST
  // /api/auth/phone/verify. Body: `{ phoneNumber, otp }`
  // (PhoneVerifyLoginRequestDto, `otp` pattern `^\d{6}$`). Response is
  // `LoginResponseDtoApiResponse` — same enveloped shape as `/auth/login`,
  // so it reuses `adaptLoginResponse`.
  verifyPhoneLogin: async (payload: PhoneVerifyRequest): Promise<LoginResponse> => {
    const { data } = await apiClient.post<unknown>("/auth/phone/verify", {
      phoneNumber: toBackendPhone(payload.phoneNumber),
      otp: payload.otp,
    });
    return adaptLoginResponse(data);
  },

  // REAL CONTRACT (confirmed live): POST /auth/register — workshop and
  // scrap signup (see src/modules/auth/register/). Since Dec 2026 the
  // backend REJECTS role 2 (Dealer) here and no longer defaults `role`, so
  // it is always sent explicitly; GENERIC_REGISTER_ROLE only yields 3/4.
  // Dealers use `registerDealer` below. Response is enveloped and carries
  // NO token — the account must verify its email before it can log in.
  registerProvider: async (payload: RegisterProviderPayload): Promise<RegisterProviderResponse> => {
    const { data } = await apiClient.post<unknown>("/auth/register", {
      fullName: payload.companyName,
      email: payload.email,
      phoneNumber: toBackendPhone(payload.phone),
      password: payload.password,
      confirmPassword: payload.confirmPassword,
      termsOfServiceAccepted: payload.termsOfServiceAccepted,
      role: GENERIC_REGISTER_ROLE[payload.providerType],
    });
    return adaptRegisterResponse(data);
  },

  // BACKEND CONTRACT (Dec 2026, owner-provided; not yet live-probed from
  // the cloud sandbox): POST /auth/register/dealer — camelCase JSON with
  // account + business + ZATCA tax + national address + payout bank fields.
  // `identityNumber` is spelled correctly here (the old endpoint used
  // `idenityNumber`). `vatNumber` is sent ONLY when Registered (1). Same
  // response envelope as /auth/register (no token; email OTP follows).
  registerDealer: async (payload: RegisterDealerPayload): Promise<RegisterProviderResponse> => {
    const identityNumber = payload.identityNumber.trim();
    const { data } = await apiClient.post<unknown>("/auth/register/dealer", {
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      phoneNumber: toBackendPhone(payload.phone),
      password: payload.password,
      confirmPassword: payload.confirmPassword,
      ...(identityNumber ? { identityNumber } : {}),
      termsOfServiceAccepted: payload.termsOfServiceAccepted,
      companyName: payload.companyName.trim(),
      commercialRegister: payload.commercialRegister.trim(),
      taxRegistrationStatus: payload.taxRegistrationStatus,
      ...(payload.taxRegistrationStatus === 1 ? { vatNumber: payload.vatNumber.trim() } : {}),
      city: payload.city.trim(),
      district: payload.district.trim(),
      street: payload.street.trim(),
      buildingNumber: payload.buildingNumber.trim(),
      postalCode: payload.postalCode.trim(),
      additionalNumber: payload.additionalNumber.trim(),
      bankName: payload.bankName.trim(),
      bankAccountHolderName: payload.bankAccountHolderName.trim(),
      iban: normalizeIban(payload.iban),
    });
    return adaptRegisterResponse(data);
  },

  // REAL CONTRACT (confirmed live): POST /auth/login expects { email, password }
  // and returns a flat (non-enveloped) body with a single `token` — no
  // refreshToken. `LoginRequest.identifier` stays as the UI-facing field name
  // (the email/password form); this is the single place that maps it onto
  // the backend's `email` field and adapts the flat response back into the
  // frontend's `LoginResponse` shape. See auth.adapter.ts.
  login: async (payload: LoginRequest): Promise<LoginResponse> => {
    const { data } = await apiClient.post<unknown>("/auth/login", {
      email: payload.identifier,
      password: payload.password,
    });
    return adaptLoginResponse(data);
  },

  // REAL CONTRACT (confirmed live, enveloped {success,message}): verifies the
  // OTP emailed after provider registration. Wrong/expired otp → 400.
  // Already a passthrough on the mock server — do not add a mock handler.
  verifyEmailOtp: async (payload: VerifyEmailOtpRequest): Promise<MessageResponse> => {
    const { data } = await apiClient.post<unknown>("/auth/verify-email-otp", payload);
    return { message: unwrapEnvelopeMessage(data) };
  },

  // REAL CONTRACT (confirmed live, enveloped {success,message,data,errors}):
  // always 200 — never reveals whether the email exists (security requirement).
  forgotPassword: async (payload: ForgotPasswordRequest): Promise<MessageResponse> => {
    const { data } = await apiClient.post<unknown>("/auth/forgot-password", payload);
    return { message: unwrapEnvelopeMessage(data) };
  },

  // REAL CONTRACT (confirmed live): invalid/expired token → 400 with
  // message "Invalid or expired password reset token." (see auth.adapter.ts
  // isInvalidResetTokenError). Password mismatch is caught client-side.
  resetPassword: async (payload: ResetPasswordRequest): Promise<MessageResponse> => {
    const { data } = await apiClient.post<unknown>("/auth/reset-password", payload);
    return { message: unwrapEnvelopeMessage(data) };
  },

  logout: async (): Promise<void> => {
    await apiClient.post("/auth/logout");
  },

  me: async (): Promise<User> => {
    const { data } = await apiClient.get<User>("/users/me");
    return data;
  },

  updateProfile: async (payload: UpdateProfileRequest): Promise<User> => {
    const { data } = await apiClient.put<User>("/users/me", payload);
    return data;
  },

  uploadAvatar: async (file: File): Promise<User> => {
    const form = new FormData();
    form.append("file", file);
    const { data } = await apiClient.post<User>("/users/me/avatar", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
};
