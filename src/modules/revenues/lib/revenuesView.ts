/**
 * Pure helpers for the admin Revenues page: URL state <-> period and wire
 * params. No React, so `scripts/check-admin-revenues.cjs` runs them offline.
 */
import {
  currentMonthRange,
  isApiDate,
  isDateRangeValid,
  toApiDate,
} from "@modules/dealer-finance/lib/financePeriods";
import {
  INCOME_CATEGORY,
  type IncomeCategory,
  type IncomesParams,
  type IncomesResult,
  type RevenuePeriod,
  type RevenuesViewState,
} from "../types";

export const INCOME_CATEGORIES: readonly IncomeCategory[] = Object.values(INCOME_CATEGORY);

interface DayRange {
  from: string | null;
  to: string | null;
}

function day(value: string | null): string | null {
  return value && isApiDate(value) ? value : null;
}

/** Known categories in a fixed order; all of them is the same as no filter. */
function readCategories(value: string | null): IncomeCategory[] {
  const asked = new Set((value ?? "").split(","));
  const known = INCOME_CATEGORIES.filter((category) => asked.has(String(category)));
  return known.length === INCOME_CATEGORIES.length ? [] : known;
}

/** Anything invalid in the URL falls back to its default. */
export function readRevenuesState(params: URLSearchParams): RevenuesViewState {
  return {
    from: day(params.get("from")),
    to: day(params.get("to")),
    categories: readCategories(params.get("type")),
  };
}

/** Defaults are dropped from the URL. */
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
  if ("categories" in change) set("type", change.categories?.join(","));
  return next;
}

export const REVENUE_PERIODS: readonly RevenuePeriod[] = [
  "all",
  "today",
  "thisMonth",
  "lastMonth",
  "thisYear",
  "custom",
];

/** `thisMonth` / `thisYear` end today; `lastMonth` is the whole previous calendar month. */
export function periodRange(period: Exclude<RevenuePeriod, "custom">, now = new Date()): DayRange {
  switch (period) {
    case "all":
      return { from: null, to: null };
    case "today":
      return { from: toApiDate(now), to: toApiDate(now) };
    case "thisMonth":
      return currentMonthRange(now);
    case "lastMonth":
      return {
        from: toApiDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: toApiDate(new Date(now.getFullYear(), now.getMonth(), 0)),
      };
    case "thisYear":
      return { from: toApiDate(new Date(now.getFullYear(), 0, 1)), to: toApiDate(now) };
  }
}

/** The last `count` calendar months, oldest first; the current one ends today. */
export function recentMonths(
  count: number,
  now = new Date(),
): { month: string; from: string; to: string }[] {
  return Array.from({ length: count }, (_, index) => {
    const back = count - 1 - index;
    const from = toApiDate(new Date(now.getFullYear(), now.getMonth() - back, 1));
    const to = toApiDate(
      back === 0 ? now : new Date(now.getFullYear(), now.getMonth() - back + 1, 0),
    );
    return { month: from.slice(0, 7), from, to };
  });
}

/** The period to highlight: the clicked one while it still fits the dates, else the first match. */
export function activePeriod(
  range: DayRange,
  picked: RevenuePeriod | null,
  now = new Date(),
): RevenuePeriod {
  const fits = (period: RevenuePeriod) => {
    if (period === "custom") return true;
    const preset = periodRange(period, now);
    return preset.from === range.from && preset.to === range.to;
  };
  if (picked && fits(picked)) return picked;
  return REVENUE_PERIODS.find(fits) ?? "custom";
}

export function hasRevenuesFilters(state: RevenuesViewState): boolean {
  return state.from !== null || state.to !== null || state.categories.length > 0;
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
    categories: state.categories.length ? state.categories : undefined,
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

/** i18n name of a row's category (the row `id`); `null` for one this build does not know. */
export function incomeCategoryKey(
  id: number,
): "sales" | "subscriptions" | "services" | "other" | null {
  switch (id) {
    case INCOME_CATEGORY.Sales:
      return "sales";
    case INCOME_CATEGORY.Subscriptions:
      return "subscriptions";
    case INCOME_CATEGORY.Services:
      return "services";
    case INCOME_CATEGORY.Other:
      return "other";
    default:
      return null;
  }
}
