/**
 * A dealer's Miqwad commission percentage — the ONE place that decides
 * whether it is assigned. Everything that depends on it (the missing-rate
 * alert, hiding products, the profile rate card) reads this hook instead of
 * looking at API fields itself. Rule: `lib/commercialRate.ts`.
 *
 * Source for both audiences: `GET /CommercialRates/dealer/{dealerId}`, which
 * a dealer may call for their own id. `data: null` = no rate. Do not use the
 * finance summary's `currentCommercialRate` for this: it reports `0` for a
 * dealer without a rate, and `0` is also a real rate.
 *
 * The record shares its cache entry with the admin's commission card. The
 * value is a percentage as sent by the API (10.00 = 10%).
 */
import { useAppSelector } from "@app/store";
import { resolveCommercialRate } from "../lib/commercialRate";
import type { FinanceScope } from "../types";
import { useDealerCommercialRateRecordQuery } from "./useCommercialRateQueries";

export type { DealerCommercialRateStatus } from "../lib/commercialRate";

const DEALER_SCOPE: FinanceScope = { kind: "dealer" };

export function useDealerCommercialRate(scope: FinanceScope = DEALER_SCOPE) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  const dealerId = scope.kind === "admin" ? scope.dealerId : Number(userId);
  const record = useDealerCommercialRateRecordQuery(dealerId, userId !== undefined);
  const { status, rate } = resolveCommercialRate(
    { record: record.data, isError: record.isError },
    scope.kind,
  );

  return {
    status,
    rate,
    isFetching: record.isFetching,
    refetch: () => void record.refetch(),
  };
}
