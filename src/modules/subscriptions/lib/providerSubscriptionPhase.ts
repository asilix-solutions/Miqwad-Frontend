/**
 * @file providerSubscriptionPhase.ts
 *
 * What a provider's own subscription means right now, derived from its dates.
 *
 * The wire `status` is a bare int enum `[1, 2]` whose meaning the backend has
 * not documented (see `SUBSCRIPTION_STATUS` in ../types.ts), so the provider
 * page never shows it directly. The period dates are unambiguous:
 *   - starts in the future → "upcoming"
 *   - end date passed      → "expired"
 *   - otherwise            → "active"
 */

import type { StatusPillTone } from "@shared/provider-ui";

export type ProviderSubscriptionPhase = "active" | "upcoming" | "expired";

const DAY_MS = 86_400_000;

export function subscriptionPhase(
  sub: { startDate: string; endDate: string },
  now: number = Date.now(),
): ProviderSubscriptionPhase {
  const start = Date.parse(sub.startDate);
  const end = Date.parse(sub.endDate);
  if (Number.isFinite(end) && end <= now) return "expired";
  if (Number.isFinite(start) && start > now) return "upcoming";
  return "active";
}

/** Whole days until `endDate`, rounded up (ends tonight → 1). Never negative. */
export function subscriptionDaysLeft(endDate: string, now: number = Date.now()): number {
  const end = Date.parse(endDate);
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, Math.ceil((end - now) / DAY_MS));
}

/** Remaining share of the period, 0–100, for the progress bar. */
export function subscriptionRemainingPercent(
  sub: { startDate: string; endDate: string },
  now: number = Date.now(),
): number {
  const start = Date.parse(sub.startDate);
  const end = Date.parse(sub.endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  const pct = ((end - now) / (end - start)) * 100;
  return Math.min(100, Math.max(0, Math.round(pct)));
}

/** Pill tone: green while active, amber in the last 7 days, red once expired. */
export function subscriptionPhaseTone(
  phase: ProviderSubscriptionPhase,
  daysLeft: number,
): StatusPillTone {
  if (phase === "expired") return "danger";
  if (phase === "upcoming") return "info";
  return daysLeft <= 7 ? "warning" : "success";
}
