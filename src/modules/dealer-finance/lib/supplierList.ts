/**
 * Pure helpers for the admin Suppliers page: URL state <-> filters, wire
 * params, aging buckets and date ranges. No React, so they are checked
 * offline by `scripts/check-admin-suppliers.cjs`.
 */
import { SUPPLIER_PAGE_SIZES, SUPPLIER_SEARCH_MAX } from "../api/suppliersApi";
import type { SupplierAging, SuppliersListState, SuppliersQueryParams } from "../types";

export const SUPPLIER_URL = {
  search: "q",
  status: "status",
  balance: "balance",
  rate: "rate",
  page: "page",
  pageSize: "size",
  /** The supplier whose details drawer is open. */
  supplier: "supplier",
} as const;

export const DEFAULT_SUPPLIER_PAGE_SIZE = 10;

function positiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Reads filters/paging from the URL; anything invalid falls back to its default. */
export function readSuppliersState(params: URLSearchParams): SuppliersListState {
  const status = params.get(SUPPLIER_URL.status);
  const balance = params.get(SUPPLIER_URL.balance);
  const rate = params.get(SUPPLIER_URL.rate);
  const size = positiveInt(params.get(SUPPLIER_URL.pageSize));
  return {
    search: (params.get(SUPPLIER_URL.search) ?? "").trim().slice(0, SUPPLIER_SEARCH_MAX),
    status: status === "active" || status === "inactive" ? status : null,
    balance: balance === "due" || balance === "settled" ? balance : null,
    rate: rate === "set" || rate === "notset" ? rate : null,
    page: positiveInt(params.get(SUPPLIER_URL.page)) ?? 1,
    pageSize:
      size !== null && (SUPPLIER_PAGE_SIZES as readonly number[]).includes(size)
        ? size
        : DEFAULT_SUPPLIER_PAGE_SIZE,
  };
}

/**
 * Applies a change to the URL. Defaults are removed so a clean list has a clean
 * URL. Any filter change goes back to page 1; other params (`view`, `supplier`)
 * are kept.
 */
export function writeSuppliersState(
  current: URLSearchParams,
  change: Partial<SuppliersListState>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
  };
  const filterChanged =
    "search" in change ||
    "status" in change ||
    "balance" in change ||
    "rate" in change ||
    "pageSize" in change;
  if ("search" in change) set(SUPPLIER_URL.search, change.search?.trim() || null);
  if ("status" in change) set(SUPPLIER_URL.status, change.status ?? null);
  if ("balance" in change) set(SUPPLIER_URL.balance, change.balance ?? null);
  if ("rate" in change) set(SUPPLIER_URL.rate, change.rate ?? null);
  if ("pageSize" in change) {
    set(
      SUPPLIER_URL.pageSize,
      change.pageSize && change.pageSize !== DEFAULT_SUPPLIER_PAGE_SIZE
        ? String(change.pageSize)
        : null,
    );
  }
  if ("page" in change && !filterChanged) {
    set(SUPPLIER_URL.page, change.page && change.page > 1 ? String(change.page) : null);
  } else if (filterChanged) {
    next.delete(SUPPLIER_URL.page);
  }
  return next;
}

export function hasSupplierFilters(state: SuppliersListState): boolean {
  return (
    Boolean(state.search) || state.status !== null || state.balance !== null || state.rate !== null
  );
}

export function toSuppliersQuery(state: SuppliersListState): SuppliersQueryParams {
  return {
    search: state.search || undefined,
    isActive: state.status === null ? undefined : state.status === "active",
    hasOutstandingBalance: state.balance === null ? undefined : state.balance === "due",
    hasCommercialRate: state.rate === null ? undefined : state.rate === "set",
    pageNumber: state.page,
    pageSize: state.pageSize,
  };
}

/**
 * Owner rule (2026-12-21, follows the backend): a dealer with no Miqwad rate
 * (`commercialRate === null`) is kept out of the Inventory, so the drawer shows
 * their products instead of the money figures and the finance pages (sales,
 * transactions, payouts, statement). Once a rate is set the finance view comes
 * back and the products move to the Inventory page. `undefined` (an older
 * build that does not send the field) keeps the finance view.
 */
export function supplierShowsFinance(commercialRate: number | null | undefined): boolean {
  return commercialRate !== null;
}

export const AGING_BUCKETS = [
  "unpaid0To30Days",
  "unpaid31To60Days",
  "unpaid61To90Days",
  "unpaidOver90Days",
] as const satisfies readonly (keyof SupplierAging)[];

export type AgingBucket = (typeof AGING_BUCKETS)[number];

/** Share of each bucket in the unpaid total (0..1); all zero when nothing is unpaid. */
export function agingShares(aging: SupplierAging): Record<AgingBucket, number> & { total: number } {
  const total = AGING_BUCKETS.reduce((sum, key) => sum + Math.max(0, aging[key]), 0);
  const share = (key: AgingBucket) => (total > 0 ? Math.max(0, aging[key]) / total : 0);
  return {
    total,
    unpaid0To30Days: share("unpaid0To30Days"),
    unpaid31To60Days: share("unpaid31To60Days"),
    unpaid61To90Days: share("unpaid61To90Days"),
    unpaidOver90Days: share("unpaidOver90Days"),
  };
}

/** "Showing X–Y of N" bounds for the current page (0–0 when empty). */
export function pageBounds(
  page: number,
  pageSize: number,
  totalCount: number,
  itemsOnPage: number,
): { from: number; to: number } {
  if (totalCount === 0 || itemsOnPage === 0) return { from: 0, to: 0 };
  const from = (page - 1) * pageSize + 1;
  return { from, to: Math.min(totalCount, from + itemsOnPage - 1) };
}

/** Page numbers with gaps (`null`) around the current page: 1 … 4 5 6 … 12. */
export function pageWindow(page: number, totalPages: number): (number | null)[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  const result: (number | null)[] = [];
  sorted.forEach((value, index) => {
    if (index > 0 && value - sorted[index - 1] > 1) result.push(null);
    result.push(value);
  });
  return result;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days elapsed since a UTC ISO instant (never negative); null when unparsable. */
export function daysSince(iso: string, now: Date = new Date()): number | null {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((now.getTime() - time) / DAY_MS));
}

/** The last instant inside an exclusive end (e.g. `monthEnd` 2027-01-01 → 2026-12-31). */
export function inclusiveEnd(exclusiveIso: string): string | null {
  const time = new Date(exclusiveIso).getTime();
  if (Number.isNaN(time)) return null;
  return new Date(time - 1).toISOString();
}

/** The tabs of the existing per-dealer finance workspace. */
export type SupplierPage = "sales" | "transactions" | "payouts" | "statement";
export const SUPPLIER_PAGES: readonly SupplierPage[] = [
  "sales",
  "transactions",
  "payouts",
  "statement",
];

/** Link into the existing dealer workspace (`/admin/transactions/dealers/:id`). */
export function supplierPageLink(supplierId: number, page?: SupplierPage) {
  return page
    ? `/admin/transactions/dealers/${supplierId}?tab=${page}`
    : `/admin/transactions/dealers/${supplierId}`;
}
