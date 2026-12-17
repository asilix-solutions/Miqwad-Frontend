/**
 * @file profileApi.ts
 *
 * Thin API layer for the generic /api/profile surface, which operates on
 * the CURRENT token holder — so it serves every role's own account (admin,
 * dealer, workshop, scrap). `/api/profile` has no role-specific prefix, so
 * it bypasses the always-mocked bridge (see shared/mocks/server.ts) and
 * hits the real .NET backend.
 */

import { apiClient } from "@shared/lib/axios";
import { unwrapEnvelope } from "@modules/auth/api/auth.adapter";
import type {
  AccountProfile,
  UpdateAccountProfileRequest,
  UpdateWorkingDaysRequest,
  ResetAccountPasswordRequest,
  ChangeAccountPhoneRequest,
  ChangeAccountPhoneVerifyRequest,
} from "../types";

/** Raw GET /api/profile record — shape unverified in swagger, tolerate anything. */
interface RawAccountProfile {
  fullName?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
  city?: string | null;
  identityNumber?: string | null;
  idenityNumber?: string | null;
  workingDays?: string | null;
  workingHours?: string | null;
  miqwadPercentage?: unknown;
  rating?: unknown;
  ratingCount?: unknown;
  [key: string]: unknown;
}

/**
 * `decimal? MiqwadPercentage`: keeps `null` (not assigned) apart from `0`.
 * A missing key, or a value of another type, stays `undefined` so callers
 * can tell "the backend did not send it" from "the admin has not set it".
 */
function adaptMiqwadPercentage(data: RawAccountProfile): number | null | undefined {
  if (!("miqwadPercentage" in data)) return undefined;
  const value = data.miqwadPercentage;
  if (value === null) return null;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function finiteNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * GET /api/profile response shape is unverified in swagger — fields are
 * best-effort; confirm against a live authenticated response and tighten
 * later. Tolerates an enveloped or flat payload, and either spelling of the
 * identity-number field (the backend uses both spellings across endpoints).
 */
function adaptProfile(raw: unknown): AccountProfile {
  const data = unwrapEnvelope<RawAccountProfile>(raw) ?? {};
  return {
    fullName: data.fullName ?? null,
    email: data.email ?? null,
    phoneNumber: data.phoneNumber ?? null,
    address: data.address ?? null,
    city: data.city ?? null,
    identityNumber: data.identityNumber ?? data.idenityNumber ?? null,
    workingDays: data.workingDays ?? null,
    workingHours: data.workingHours ?? null,
    miqwadPercentage: adaptMiqwadPercentage(data),
    rating: finiteNumberOrNull(data.rating),
    ratingCount: finiteNumberOrNull(data.ratingCount),
  };
}

export const profileApi = {
  getProfile: async (): Promise<AccountProfile> => {
    const { data } = await apiClient.get("/profile");
    return adaptProfile(data);
  },

  updateProfile: async (payload: UpdateAccountProfileRequest): Promise<AccountProfile> => {
    const { data } = await apiClient.put("/profile", payload);
    return adaptProfile(data);
  },

  resetPassword: async (payload: ResetAccountPasswordRequest): Promise<void> => {
    await apiClient.post("/profile/reset-password", payload);
  },

  changePhoneRequest: async (payload: ChangeAccountPhoneRequest): Promise<void> => {
    await apiClient.post("/profile/change-phone-number", payload);
  },

  changePhoneVerify: async (payload: ChangeAccountPhoneVerifyRequest): Promise<void> => {
    await apiClient.post("/profile/change-phone-number/verify", payload);
  },

  /**
   * WorkshopOwner-only today (SalvageSpecialist/scrap gets a 400 — see
   * types.ts). Both fields are always sent together; omitting one nulls it.
   */
  updateWorkingDays: async (payload: UpdateWorkingDaysRequest): Promise<void> => {
    await apiClient.put("/profile/working-days", payload);
  },
};
