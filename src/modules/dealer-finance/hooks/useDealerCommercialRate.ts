/**
 * A dealer's Miqwad commission percentage — the ONE place that decides
 * whether it is assigned. Everything that depends on it (the "commission
 * setup required" alert, hiding products, the profile rate card) reads this
 * hook instead of looking at API fields itself. Rule: `lib/commercialRate.ts`.
 *
 * Sources:
 * - Dealer (own account): `GET /api/profile` → `miqwadPercentage`
 *   (`decimal?`). While a backend build does not send that field yet, falls
 *   back to `GET /financial-accounts/me/summary` → `currentCommercialRate`.
 * - Admin (one dealer): `GET /financial-accounts/{dealerId}/summary` →
 *   `currentCommercialRate` — `/api/profile` only describes the caller.
 *
 * Product rule (mirrors the backend): `null` = not assigned, so the dealer's
 * products are not listed anywhere. `0` is a real, assigned rate. The value is
 * a percentage as sent by the API (10.00 = 10%).
 *
 * The summary uses the current-month filters, so it shares its cache entry
 * with the "monthly sales" card / finance overview and costs no extra request.
 */
import { useState } from "react";
import { useAppSelector } from "@app/store";
import { useAccountProfileQuery } from "@modules/profile/hooks/useProfileQueries";
import { currentMonthRange } from "../lib/financePeriods";
import { needsSummaryFallback, resolveCommercialRate } from "../lib/commercialRate";
import type { FinanceScope } from "../types";
import { useDealerSummaryQuery } from "./useDealerFinanceQueries";

export type { DealerCommercialRateStatus } from "../lib/commercialRate";

const DEALER_SCOPE: FinanceScope = { kind: "dealer" };

export function useDealerCommercialRate(scope: FinanceScope = DEALER_SCOPE) {
  const isSignedIn = useAppSelector((state) => !!state.auth.user);
  const isDealer = scope.kind === "dealer";
  const [monthRange] = useState(currentMonthRange);

  const profile = useAccountProfileQuery(isSignedIn && isDealer);
  const profileRead = isDealer
    ? {
        hasData: profile.data !== undefined,
        rate: profile.data?.miqwadPercentage,
        isError: profile.isError,
      }
    : null;
  const needsSummary = needsSummaryFallback(profileRead);
  const summary = useDealerSummaryQuery(scope, monthRange, isSignedIn && needsSummary);

  const { status, rate, source } = resolveCommercialRate(profileRead, {
    // keepPreviousData would otherwise show the previous dealer's rate.
    hasData: summary.data !== undefined && !summary.isPlaceholderData,
    rate: summary.data?.currentCommercialRate,
    isError: summary.isError,
  });

  return {
    status,
    rate,
    isFetching: source === "profile" ? profile.isFetching : summary.isFetching,
    refetch: () => void (source === "profile" ? profile.refetch() : summary.refetch()),
  };
}
