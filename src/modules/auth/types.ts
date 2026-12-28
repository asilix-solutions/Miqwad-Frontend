/**
 * Auth domain types — mirror what the backend will return
 * once the .NET implementation matches the MVP spec.
 */

import type { ProviderType } from "@modules/providers/types";

export type UserRole = "customer" | "provider" | "driver" | "admin" | "super_admin";

/**
 * Provider KYC state stored on the user object so the router
 * can quickly decide whether to send a provider to the pending
 * page versus the full provider dashboard.
 */
export type ProviderStatus = "pending" | "approved" | "rejected";

export interface User {
  id: string;
  phoneNumber: string;
  fullName: string;
  email: string | null;
  role: UserRole;
  avatarUrl: string | null;
  isProfileComplete: boolean;
  /** Populated only when role === "provider". */
  providerId?: number | null;
  providerStatus?: ProviderStatus | null;
  /** Provider sub-type, populated only when role === "provider". */
  providerType?: ProviderType | null;
  /** Optional rejection reason set by an admin. */
  providerRejectionReason?: string | null;
  /**
   * Granular permission codes for role-based access control.
   *
   * Optional so that existing User objects (e.g. deserialized from
   * localStorage before this field existed) degrade gracefully —
   * `undefined` is treated as "no permissions" by `hasPermission()`.
   * The auth boundary (login/verify-otp) should always populate this
   * field; downstream code must never assume it is present.
   */
  permissions?: string[];
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * REAL CONTRACT (confirmed live via Swagger `PhoneLoginRequestDto`):
 * POST /api/auth/phone/login — sends an OTP to the given phone. `phoneNumber` is the
 * local Saudi mobile form (`5XXXXXXXX`); `authApi.phoneLogin` converts it to
 * the backend's `00966XXXXXXXXX` shape.
 */
export interface PhoneLoginRequest {
  phoneNumber: string;
}

/**
 * REAL CONTRACT (confirmed live via Swagger `PhoneVerifyLoginRequestDto`):
 * POST /api/auth/phone/verify — `otp` must match `^\d{6}$`. Response is the
 * same `LoginResponseDto` shape as `/auth/login`, adapted via
 * `adaptLoginResponse`.
 */
export interface PhoneVerifyRequest {
  phoneNumber: string;
  otp: string;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface LoginResponse extends AuthTokens {
  user: User;
}

export interface UpdateProfileRequest {
  fullName: string;
  email?: string;
  role: UserRole;
}

/**
 * Payload for the per-type provider signup engine. `providerType` is
 * captured from the /register/{type} route and mapped to the backend's
 * numeric role in the api layer (see `register/providerRole.ts`).
 */
export interface RegisterProviderPayload {
  /** Dealers never use this payload — they register via `RegisterDealerPayload`. */
  providerType: GenericRegisterProviderType;
  companyName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  termsOfServiceAccepted: boolean;
}

/**
 * Provider types that still register through POST /api/auth/register.
 * Since Dec 2026 that endpoint rejects role 2 (Dealer) with a 400, so the
 * dealer type is excluded at the type level.
 */
export type GenericRegisterProviderType = Exclude<ProviderType, "dealer">;

/** ZATCA VAT registration: 1 = Registered, 2 = Not registered. */
export type TaxRegistrationStatus = 1 | 2;

/**
 * Domain payload for POST /api/auth/register/dealer. `phone` is the local
 * 9-digit mobile and `iban` may still contain spaces/lowercase — the API
 * layer normalizes both, omits `vatNumber` unless Registered and omits an
 * empty `identityNumber`.
 */
export interface RegisterDealerPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  identityNumber: string;
  termsOfServiceAccepted: boolean;
  companyName: string;
  commercialRegister: string;
  taxRegistrationStatus: TaxRegistrationStatus;
  vatNumber: string;
  city: string;
  district: string;
  street: string;
  buildingNumber: string;
  postalCode: string;
  additionalNumber: string;
  bankName: string;
  bankAccountHolderName: string;
  iban: string;
}

/**
 * REAL CONTRACT (confirmed live): POST /api/auth/register returns NO
 * token — the account still needs email verification before it can log
 * in. `message` is the backend's enveloped top-level message (e.g.
 * "...verify your email").
 */
export interface RegisterProviderResponse {
  id: string;
  fullName: string;
  email: string;
  userRole: number;
  message: string;
}

/** Session-less mutation — verifies the OTP emailed after provider registration. */
export interface VerifyEmailOtpRequest {
  email: string;
  otp: string;
}

/** Session-less mutation — emails a new verification OTP. */
export interface ResendEmailOtpRequest {
  email: string;
}

/** Session-less mutation — sends a reset link if the email exists. */
export interface ForgotPasswordRequest {
  email: string;
}

/** Session-less mutation — sets a new password from an emailed token. */
export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
  confirmPassword: string;
}

/** Shared shape for the enveloped `{ success, message }` mutations above. */
export interface MessageResponse {
  message: string;
}
