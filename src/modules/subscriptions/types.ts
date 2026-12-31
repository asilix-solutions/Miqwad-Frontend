/**
 * @file Data types for the Subscriptions module (admin Super Admin panel).
 *
 * Built to the CONFIRMED live backend shape (write-probe 2026-09-05), NOT to
 * Swagger — Swagger's response examples lie about enum wire types. See
 * `scratchpad/SUBSCRIPTIONS_DIAGNOSIS.md`.
 *
 * Real endpoints:
 *   - GET/POST         /api/SubscriptionPlans
 *   - GET/PUT          /api/SubscriptionPlans/{id}
 *   - PATCH            /api/SubscriptionPlans/{id}/activate
 *   - PATCH            /api/SubscriptionPlans/{id}/deactivate
 *   - GET              /api/ProviderSubscriptions
 *   - POST             /api/ProviderSubscriptions        (admin grant)
 *   - GET              /api/ProviderSubscriptions/{id}
 *   - GET              /api/ProviderSubscriptions/active/{userId}
 *
 * There is NO DELETE for plans and NO cancel/update for provider
 * subscriptions on the real backend — do not model them.
 */

// =============================================================================
// Enum wire types + isolated mappings
// =============================================================================

/**
 * `status` on ProviderSubscription is a raw int enum (values [1, 2]).
 *
 * TODO: confirm enum mapping with backend team (0 live rows existed at probe
 * time; meaning of 1/2 is UNCONFIRMED — convention only). Flip here if wrong.
 */
export const SUBSCRIPTION_STATUS = {
  active: 1,
  expired: 2,
} as const;

export type SubscriptionStatusValue =
  (typeof SUBSCRIPTION_STATUS)[keyof typeof SUBSCRIPTION_STATUS];

/** Reverse lookup: wire int -> stable key (for i18n / display). */
export const SUBSCRIPTION_STATUS_LABEL_KEY: Record<number, "active" | "expired"> = {
  [SUBSCRIPTION_STATUS.active]: "active",
  [SUBSCRIPTION_STATUS.expired]: "expired",
};

// =============================================================================
// SubscriptionPlan — list row === detail (backend returns no extra fields)
// =============================================================================

/**
 * Exhaustive response DTO for `GET /api/SubscriptionPlans[/{id}]`.
 * Plans have NO `status` field — only `isActive`.
 * `createdAt` / `updatedAt` come back WITHOUT a 'Z'/offset and are
 * normalised to UTC ISO strings by the api layer.
 */
export interface SubscriptionPlan {
  id: number;
  name: string;
  description: string | null;
  /** Before VAT. TRUE decimal (99.50 preserved) — not int-bound. */
  price: number;
  /** VAT on `price`, and the amount the provider pays. */
  taxAmount: number;
  totalPrice: number;
  /** Plan length. Replaced the old `billingCycle`; 0 on a leftover test row. */
  durationInDays: number;
  isActive: boolean;
  /** ISO string, normalised to UTC by the api layer. */
  createdAt: string;
  /** ISO string (UTC-normalised) or null. */
  updatedAt: string | null;
}

/**
 * Create/Update payload for `POST /api/SubscriptionPlans` and
 * `PUT /api/SubscriptionPlans/{id}`. `durationInDays` is required (≥ 1): the
 * older `billingCycle` body is refused with 400.
 */
export interface SubscriptionPlanWritePayload {
  name: string;
  description?: string | null;
  price: number;
  durationInDays: number;
}

// =============================================================================
// ProviderSubscription
// =============================================================================

/**
 * Exhaustive response DTO for `GET /api/ProviderSubscriptions[/{id}]`.
 * Real fields ONLY — there is no `providerType` or `price` on
 * this DTO (those live on SubscriptionPlan and would need a join).
 */
export interface ProviderSubscription {
  id: number;
  userId: number;
  userFullName: string | null;
  subscriptionPlanId: number;
  subscriptionPlanName: string | null;
  /** ISO string, UTC-normalised by the api layer. */
  startDate: string;
  /** ISO string, UTC-normalised by the api layer. */
  endDate: string;
  /** Raw int enum [1, 2]. See {@link SUBSCRIPTION_STATUS}. */
  status: number;
  /**
   * Invoice of the payment that opened this subscription. In Swagger since
   * the checkout flow was added (not in the 2026-09 probe) — may be absent.
   */
  invoiceId?: number | null;
  /** ISO string, UTC-normalised by the api layer. */
  createdAt: string;
  /** ISO string (UTC-normalised) or null. */
  updatedAt: string | null;
}

// =============================================================================
// Provider self-service (workshop / scrap "الاشتراك" page)
// =============================================================================

/**
 * Plan details shown next to a provider's own subscription, read from
 * `GET /api/SubscriptionPlans/{id}`. Current Swagger (2026-12-17) lists
 * `price`, `taxRate`, `taxAmount`, `totalPrice` and `durationInDays` on the
 * plan DTO; none of them is live-verified for provider tokens yet, so every
 * field is read defensively and may be null.
 */
export interface ProviderPlanDetails {
  id: number;
  name: string | null;
  description: string | null;
  price: number | null;
  taxAmount: number | null;
  totalPrice: number | null;
  durationInDays: number | null;
}

// =============================================================================
// Admin grant
// =============================================================================

/** Payload for `POST /api/ProviderSubscriptions` (admin only). Dates are UTC. */
export interface GrantSubscriptionPayload {
  userId: number;
  subscriptionPlanId: number;
  startDate: string;
  endDate: string;
}

/** A workshop owner or salvage specialist the admin can grant a plan to. */
export interface SubscriberOption {
  id: number;
  fullName: string | null;
  phoneNumber: string | null;
  roleId: number;
}
