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
 * - Admin (one dealer): `GET /CommercialRates/dealer/{dealerId}` (`data: null`
 *   = no rate = not configured) — `/api/profile` only describes the caller.
 *   An inactive record is still configured (its card shows "Inactive").
 *
 * Product rule (mirrors the backend): `null` = not assigned, so the dealer's
 * products are not listed anywhere. `0` is a real, assigned rate. The value is
 * a percentage as sent by the API (10.00 = 10%).
 *
 * The dealer fallback summary uses the current-month filters, so it shares its
 * cache entry with the "monthly sales" card and costs no extra request. The
 * admin record shares its cache entry with the commission card.
 */
import { useState } from "react";
import { useAppSelector } from "@app/store";
import { useAccountProfileQuery } from "@modules/profile/hooks/useProfileQueries";
import { currentMonthRange } from "../lib/financePeriods";
import { needsSummaryFallback, resolveCommercialRate } from "../lib/commercialRate";
import type { FinanceScope } from "../types";
import { useDealerSummaryQuery } from "./useDealerFinanceQueries";
import { useDealerCommercialRateRecordQuery } from "./useCommercialRateQueries";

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
  const needsSummary = isDealer && needsSummaryFallback(profileRead);
  const summary = useDealerSummaryQuery(scope, monthRange, isSignedIn && needsSummary);
  const record = useDealerCommercialRateRecordQuery(
    scope.kind === "admin" ? scope.dealerId : 0,
    isSignedIn && scope.kind === "admin",
  );

  const fallback = isDealer
    ? {
        // keepPreviousData would otherwise show a stale rate.
        hasData: summary.data !== undefined && !summary.isPlaceholderData,
        rate: summary.data?.currentCommercialRate,
        isError: summary.isError,
      }
    : {
        hasData: record.data !== undefined,
        rate: record.data === undefined ? undefined : (record.data?.rate ?? null),
        isError: record.isError,
      };
  const { status, rate, source } = resolveCommercialRate(profileRead, fallback);
  const secondary = isDealer ? summary : record;

  return {
    status,
    rate,
    isFetching: source === "profile" ? profile.isFetching : secondary.isFetching,
    refetch: () => void (source === "profile" ? profile.refetch() : secondary.refetch()),
  };
}
