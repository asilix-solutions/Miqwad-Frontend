/**
 * The signed-in dealer's current Miqwad commercial rate, read from
 * `GET /financial-accounts/me/summary` → `currentCommercialRate`.
 *
 * Product rule (mirrors the backend): a dealer whose rate is `null` has no
 * products on Miqwad, so the dealer dashboard must not render them either.
 * The rate is a percentage as sent by the API (10.00 = 10%).
 *
 * Shares its cache entry with the dashboard's "monthly sales" card (same
 * scope + current-month filters), so it costs no extra request there.
 */
import { useState } from "react";
import { useAppSelector } from "@app/store";
import { currentMonthRange } from "../lib/financePeriods";
import { useDealerSummaryQuery } from "./useDealerFinanceQueries";

const DEALER_SCOPE = { kind: "dealer" } as const;

export type DealerCommercialRateStatus = "loading" | "error" | "missing" | "set";

export function useDealerCommercialRate() {
  const isSignedIn = useAppSelector((state) => !!state.auth.user);
  const [monthRange] = useState(currentMonthRange);
  const summary = useDealerSummaryQuery(DEALER_SCOPE, monthRange, isSignedIn);
  const rate = summary.data?.currentCommercialRate ?? null;

  const status: DealerCommercialRateStatus = summary.data
    ? rate === null
      ? "missing"
      : "set"
    : summary.isError
      ? "error"
      : "loading";

  return {
    status,
    rate,
    isFetching: summary.isFetching,
    refetch: () => void summary.refetch(),
  };
}
