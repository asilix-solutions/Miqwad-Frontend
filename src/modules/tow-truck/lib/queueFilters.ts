/**
 * @file queueFilters.ts
 * @description Tow queue filters, kept in the URL so a refresh, a shared link
 * or Back from an order restores exactly the same list.
 *
 * Every filter here is applied by the backend (`GET /api/Orders`), because the
 * list is paginated: filtering one loaded page in the browser would hide
 * matches on other pages and make totals wrong.
 *
 * Supported today (live-confirmed on GET /api/Orders, see OrderFilters.tsx and
 * BACKEND_VERIFIED_FACTS.md): `FilterBy=trackNumber`, `ServiceType`,
 * `DateFilterBy=createdAt` + `FromDate`/`ToDate`, `SortBy=createdAt` + `SortDescending`.
 *
 * Order status uses the `Status` query parameter. It was ignored by the server
 * in the Oct 2026 probe, so the page checks every filtered response and says so
 * when rows of another status come back (`statusFilterIgnored`).
 *
 * TODO(backend): payment status and "has driver" filters plus per-status
 * counts are not supported. Never filter a single page on the client.
 */
import { orderStatusToNumber } from "@modules/orders/lib/orderEnums";
import type { OrderStatus } from "@modules/orders/types";

export type QueueDateRange = "all" | "today" | "7d" | "30d" | "custom";
export type QueueSort = "newest" | "oldest";
export type QueueStatus = "all" | OrderStatus;

export interface QueueFilters {
  track: string;
  status: QueueStatus;
  range: QueueDateRange;
  /** Local calendar dates (yyyy-mm-dd); used only when `range === "custom"`. */
  from: string;
  to: string;
  sort: QueueSort;
}

export const DATE_RANGES: readonly QueueDateRange[] = ["all", "today", "7d", "30d", "custom"];
/** In the order a request moves through. */
export const STATUS_FILTERS: readonly QueueStatus[] = [
  "all",
  "InWaiting",
  "Ready",
  "Shipped",
  "Received",
  "Canceled",
];

/** URL keys owned by the queue filters (page/preview are handled by the page). */
export const QUEUE_FILTER_KEYS = ["trackNumber", "status", "range", "from", "to", "sort"] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isCalendarDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

export function toCalendarDate(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

function daysAgo(today: Date, days: number): string {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
  return toCalendarDate(date);
}

export function readQueueFilters(params: URLSearchParams): QueueFilters {
  const rawRange = params.get("range");
  const range = DATE_RANGES.includes(rawRange as QueueDateRange)
    ? (rawRange as QueueDateRange)
    : "all";
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const rawStatus = params.get("status");
  return {
    track: params.get("trackNumber")?.trim() ?? "",
    status: STATUS_FILTERS.includes(rawStatus as QueueStatus) ? (rawStatus as QueueStatus) : "all",
    range,
    from: range === "custom" && isCalendarDate(from) ? from : "",
    to: range === "custom" && isCalendarDate(to) ? to : "",
    sort: params.get("sort") === "oldest" ? "oldest" : "newest",
  };
}

/** Writes a filter change into the URL, dropping defaults and resetting to page 1. */
export function writeQueueFilters(
  current: URLSearchParams,
  patch: Partial<QueueFilters>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  const merged = { ...readQueueFilters(current), ...patch };
  const set = (key: string, value: string, isDefault: boolean) => {
    if (isDefault || !value) next.delete(key);
    else next.set(key, value);
  };
  set("trackNumber", merged.track.trim(), false);
  set("status", merged.status, merged.status === "all");
  set("range", merged.range, merged.range === "all");
  const custom = merged.range === "custom";
  set("from", merged.from, !custom || !isCalendarDate(merged.from));
  set("to", merged.to, !custom || !isCalendarDate(merged.to));
  set("sort", merged.sort, merged.sort === "newest");
  next.delete("page");
  return next;
}

export function clearQueueFilters(current: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(current);
  QUEUE_FILTER_KEYS.forEach((key) => next.delete(key));
  next.delete("page");
  return next;
}

/** Only the filter keys, for carrying the same view across service workspaces. */
export function pickQueueFilterParams(search: URLSearchParams | string): URLSearchParams {
  const source = new URLSearchParams(search);
  const next = new URLSearchParams();
  QUEUE_FILTER_KEYS.forEach((key) => {
    const value = source.get(key)?.trim();
    if (value) next.set(key, value);
  });
  return writeQueueFilters(next, {});
}

export type QueueDateProblem = "fromAfterTo" | null;

export function queueDateProblem(filters: QueueFilters): QueueDateProblem {
  if (filters.range !== "custom" || !filters.from || !filters.to) return null;
  return filters.from > filters.to ? "fromAfterTo" : null;
}

/** Inclusive local calendar window, or null when no date filter applies. */
export function queueDateWindow(
  filters: QueueFilters,
  today: Date = new Date(),
): { from?: string; to?: string } | null {
  switch (filters.range) {
    case "today":
      return { from: toCalendarDate(today), to: toCalendarDate(today) };
    case "7d":
      return { from: daysAgo(today, 6), to: toCalendarDate(today) };
    case "30d":
      return { from: daysAgo(today, 29), to: toCalendarDate(today) };
    case "custom":
      if (queueDateProblem(filters) || (!filters.from && !filters.to)) return null;
      return { from: filters.from || undefined, to: filters.to || undefined };
    default:
      return null;
  }
}

export interface QueueRequestFilters {
  /** Numeric order status for the `Status` query parameter. */
  status?: number;
  filterBy?: "trackNumber";
  filterValue?: string;
  dateFilterBy?: "createdAt";
  fromDate?: string;
  toDate?: string;
  sortDescending: boolean;
}

/**
 * The backend stores `createdAt` in UTC (a request created "now" came back 3 h in
 * the past for an Asia/Aden user when read as local time). So the user's local
 * calendar day is sent as an explicit UTC instant range, not a bare local time.
 */
function localDayBoundary(day: string, edge: "start" | "end"): string {
  const [y, m, d] = day.split("-").map(Number);
  const date =
    edge === "start" ? new Date(y, m - 1, d, 0, 0, 0, 0) : new Date(y, m - 1, d, 23, 59, 59, 999);
  return date.toISOString();
}

/** Maps URL filters to the verified GET /api/Orders parameters. */
export function queueRequestFilters(
  filters: QueueFilters,
  today: Date = new Date(),
): QueueRequestFilters {
  const window = queueDateWindow(filters, today);
  return {
    status: filters.status === "all" ? undefined : orderStatusToNumber(filters.status),
    filterBy: filters.track ? "trackNumber" : undefined,
    filterValue: filters.track || undefined,
    dateFilterBy: window ? "createdAt" : undefined,
    // Whole local days, both ends inclusive, sent as UTC instants.
    fromDate: window?.from ? localDayBoundary(window.from, "start") : undefined,
    toDate: window?.to ? localDayBoundary(window.to, "end") : undefined,
    sortDescending: filters.sort === "newest",
  };
}

export function activeQueueFilterCount(filters: QueueFilters): number {
  let count = 0;
  if (filters.track) count += 1;
  if (filters.status !== "all") count += 1;
  if (filters.range !== "all" && (filters.range !== "custom" || filters.from || filters.to))
    count += 1;
  if (filters.sort !== "newest") count += 1;
  return count;
}

/**
 * True when a status filter is on but the server returned rows of another
 * status, i.e. it ignored `Status`. The rows are still shown as returned.
 */
export function statusFilterIgnored(
  filters: QueueFilters,
  statusCodes: readonly (number | null | undefined)[],
): boolean {
  if (filters.status === "all") return false;
  const wanted = orderStatusToNumber(filters.status);
  return statusCodes.some((code) => typeof code === "number" && code !== wanted);
}
