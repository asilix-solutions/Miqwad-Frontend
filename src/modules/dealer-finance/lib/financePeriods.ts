/**
 * Date/period helpers for dealer finance.
 *
 * - Filters (`from`, `to`) are inclusive whole days sent as `YYYY-MM-DD`.
 * - Statement and trend periods are UTC; statement `periodEnd` is exclusive.
 * - Trend only returns periods that had sales; the chart fills the gaps.
 */
import { DEALER_TREND_GROUPING, type DealerTrendGrouping, type FinanceTrendPoint } from "../types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Period boundaries are UTC; the API may omit the `Z` (e.g. `2026-12-01T00:00:00`). */
export function asUtcIso(iso: string): string {
  return /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Local calendar day → `YYYY-MM-DD` (what a date input shows the user). */
export function toApiDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isApiDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

/** `from` after `to` is rejected by the API (400); catch it before sending. */
export function isDateRangeValid(from?: string, to?: string): boolean {
  return !from || !to || from <= to;
}

/** First day of the current local month → today (inclusive). */
/** The calendar day before an API date (`YYYY-MM-DD`), or `null` if invalid. */
export function previousApiDay(value: string): string | null {
  if (!isApiDate(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  const previous = new Date(Date.UTC(year, month - 1, day - 1));
  return previous.toISOString().slice(0, 10);
}

export function currentMonthRange(now = new Date()): { from: string; to: string } {
  return {
    from: toApiDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: toApiDate(now),
  };
}

/** Exclusive `periodEnd` → the last day the statement covers, as a UTC ISO string. */
export function statementLastDay(periodEndIso: string): string {
  const end = new Date(asUtcIso(periodEndIso));
  return new Date(end.getTime() - DAY_MS).toISOString();
}

/** Statement months are UTC months. */
export function currentUtcMonth(now = new Date()): { year: number; month: number } {
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

/** `YYYY-MM` (month input) ↔ `{ year, month }`. */
export function parseMonthInput(value: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  return { year, month };
}

export function toMonthInput(period: { year: number; month: number }): string {
  return `${period.year}-${pad(period.month)}`;
}

/** Normalises a backend period start (with or without `Z`) to a UTC day key. */
function utcDayKey(iso: string): string {
  return new Date(asUtcIso(iso)).toISOString().slice(0, 10);
}

function nextPeriod(date: Date, groupBy: DealerTrendGrouping): Date {
  const next = new Date(date);
  if (groupBy === DEALER_TREND_GROUPING.Month) next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCDate(next.getUTCDate() + (groupBy === DEALER_TREND_GROUPING.Week ? 7 : 1));
  return next;
}

/** Upper bound for gap filling so a wide range never renders thousands of bars. */
const MAX_FILLED_PERIODS = 400;

/**
 * Inserts zero rows for periods without sales between the first and last
 * returned period, keeping the server's own period starts untouched.
 */
export function fillTrendGaps(
  points: FinanceTrendPoint[],
  groupBy: DealerTrendGrouping,
): FinanceTrendPoint[] {
  if (points.length < 2) return points;
  const sorted = [...points].sort((a, b) =>
    utcDayKey(a.periodStart).localeCompare(utcDayKey(b.periodStart)),
  );
  const byKey = new Map(sorted.map((point) => [utcDayKey(point.periodStart), point]));
  const lastKey = utcDayKey(sorted[sorted.length - 1].periodStart);
  const filled: FinanceTrendPoint[] = [];
  let cursor = new Date(`${utcDayKey(sorted[0].periodStart)}T00:00:00Z`);
  while (filled.length < MAX_FILLED_PERIODS) {
    const key = cursor.toISOString().slice(0, 10);
    filled.push(
      byKey.get(key) ?? {
        periodStart: `${key}T00:00:00Z`,
        sales: 0,
        earned: 0,
        pendingDelivery: 0,
        units: 0,
      },
    );
    if (key >= lastKey) return filled;
    cursor = nextPeriod(cursor, groupBy);
  }
  // Too many periods to fill safely: show only the real ones.
  return sorted;
}
