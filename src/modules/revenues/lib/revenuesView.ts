/**
 * Pure helpers for the admin Revenues page: URL state <-> period and wire
 * params. No React, so `scripts/check-admin-revenues.cjs` runs them offline.
 */
import { SUPPLIER_PAGE_SIZES } from "@modules/dealer-finance/api/suppliersApi";
import {
  currentMonthRange,
  isApiDate,
  isDateRangeValid,
  toApiDate,
} from "@modules/dealer-finance/lib/financePeriods";
import type { IncomesParams, IncomesResult, RevenuePeriod, RevenuesViewState } from "../types";

export const DEFAULT_REVENUES_PAGE_SIZE = 10;

interface DayRange {
  from: string | null;
  to: string | null;
}

function positiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function day(value: string | null): string | null {
  return value && isApiDate(value) ? value : null;
}

/** Anything invalid in the URL falls back to its default. */
export function readRevenuesState(params: URLSearchParams): RevenuesViewState {
  const size = positiveInt(params.get("size"));
  return {
    from: day(params.get("from")),
    to: day(params.get("to")),
    page: positiveInt(params.get("page")) ?? 1,
    pageSize:
      size !== null && (SUPPLIER_PAGE_SIZES as readonly number[]).includes(size)
        ? size
        : DEFAULT_REVENUES_PAGE_SIZE,
  };
}

/** Defaults are dropped from the URL; a new period or page size returns to page 1. */
export function writeRevenuesState(
  current: URLSearchParams,
  change: Partial<RevenuesViewState>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null | undefined) => {
    if (value) next.set(key, value);
    else next.delete(key);
  };
  if ("from" in change) set("from", change.from);
  if ("to" in change) set("to", change.to);
  if ("pageSize" in change) {
    set("size", change.pageSize === DEFAULT_REVENUES_PAGE_SIZE ? null : String(change.pageSize));
  }
  const resetsPage = "from" in change || "to" in change || "pageSize" in change;
  if (resetsPage) next.delete("page");
  else if (change.page !== undefined) set("page", change.page > 1 ? String(change.page) : null);
  return next;
}

/** `thisMonth` ends today; `lastMonth` is the whole previous calendar month. */
export function periodRange(period: Exclude<RevenuePeriod, "custom">, now = new Date()): DayRange {
  if (period === "all") return { from: null, to: null };
  if (period === "thisMonth") return currentMonthRange(now);
  return {
    from: toApiDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
    to: toApiDate(new Date(now.getFullYear(), now.getMonth(), 0)),
  };
}

export function periodOf(range: DayRange, now = new Date()): RevenuePeriod {
  const match = (["all", "thisMonth", "lastMonth"] as const).find((period) => {
    const preset = periodRange(period, now);
    return preset.from === range.from && preset.to === range.to;
  });
  return match ?? "custom";
}

/** The first / last millisecond of a local calendar day, as a UTC instant. */
function dayBoundary(value: string, edge: "start" | "end"): string {
  const [year, month, date] = value.split("-").map(Number);
  return (
    edge === "start"
      ? new Date(year, month - 1, date)
      : new Date(year, month - 1, date, 23, 59, 59, 999)
  ).toISOString();
}

export function isRevenuesPeriodValid(state: DayRange): boolean {
  return isDateRangeValid(state.from ?? undefined, state.to ?? undefined);
}

export function toIncomesParams(state: RevenuesViewState): IncomesParams {
  return {
    fromDate: state.from ? dayBoundary(state.from, "start") : undefined,
    toDate: state.to ? dayBoundary(state.to, "end") : undefined,
    pageNumber: state.page,
    pageSize: state.pageSize,
  };
}

/**
 * The response repeats the period it applied. When a period was asked for and
 * a bound is missing there, the totals may cover all time: the page says so
 * instead of showing them as that period's revenue.
 */
export function isPeriodUnconfirmed(
  state: DayRange,
  result: Pick<IncomesResult, "from" | "to">,
): boolean {
  return (state.from !== null && !result.from) || (state.to !== null && !result.to);
}
