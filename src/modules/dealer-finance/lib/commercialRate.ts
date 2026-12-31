/**
 * Pure rule behind `useDealerCommercialRate`: turns the dealer's commercial
 * rate record into one status. No record = not assigned ("missing"); any
 * number, including `0`, is assigned ("set").
 */
import type { CommercialRate, FinanceScope } from "../types";

export type DealerCommercialRateStatus = "loading" | "error" | "missing" | "set";

export interface CommercialRateRead {
  /** `undefined` = not read yet, `null` = the dealer has no rate. */
  record: Pick<CommercialRate, "rate" | "isActive"> | null | undefined;
  isError: boolean;
}

export interface ResolvedCommercialRate {
  status: DealerCommercialRateStatus;
  rate: number | null;
}

/**
 * An inactive record hides the dealer's products just like no record, so the
 * dealer sees it as missing. For the admin it is still configured: their
 * commission card shows it as "Inactive".
 */
export function resolveCommercialRate(
  { record, isError }: CommercialRateRead,
  audience: FinanceScope["kind"],
): ResolvedCommercialRate {
  if (record === undefined) return { status: isError ? "error" : "loading", rate: null };
  if (record === null || (audience === "dealer" && !record.isActive)) {
    return { status: "missing", rate: null };
  }
  return { status: "set", rate: record.rate };
}
