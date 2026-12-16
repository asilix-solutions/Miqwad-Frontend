/**
 * Pure helpers for the admin Warehouse page: URL state <-> view state, wire
 * params and stock-status mapping. No React, so they are checked offline by
 * `scripts/check-admin-warehouse.cjs`.
 */
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  LOW_STOCK_THRESHOLD_MAX,
  WAREHOUSE_PAGE_SIZES,
  WAREHOUSE_SEARCH_MAX,
} from "../api/warehouseApi";
import {
  STOCK_STATUS,
  type StockStatusCode,
  type StockStatusKey,
  type WarehouseDealersParams,
  type WarehouseStockParams,
  type WarehouseSummaryParams,
  type WarehouseViewState,
} from "../types";

export const WAREHOUSE_URL = {
  tab: "tab",
  threshold: "low",
  dealer: "dealer",
  search: "q",
  status: "stock",
  active: "active",
  page: "page",
  pageSize: "size",
  dealerSearch: "dq",
  dealerPage: "dpage",
  dealerPageSize: "dsize",
} as const;

export const DEFAULT_WAREHOUSE_PAGE_SIZE = 10;

export const STOCK_STATUS_KEYS: readonly StockStatusKey[] = ["inStock", "lowStock", "outOfStock"];

/** URL value of each status (short and readable when a link is shared). */
const STATUS_URL: Record<StockStatusKey, string> = {
  inStock: "in",
  lowStock: "low",
  outOfStock: "out",
};

export function stockStatusKey(code: StockStatusCode): StockStatusKey {
  return code === STOCK_STATUS.outOfStock
    ? "outOfStock"
    : code === STOCK_STATUS.lowStock
      ? "lowStock"
      : "inStock";
}

function positiveInt(value: string | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function pageSize(value: string | null): number {
  const size = positiveInt(value);
  return size !== null && (WAREHOUSE_PAGE_SIZES as readonly number[]).includes(size)
    ? size
    : DEFAULT_WAREHOUSE_PAGE_SIZE;
}

/** Clamps a typed threshold into the backend range (0..1,000,000). */
export function clampThreshold(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LOW_STOCK_THRESHOLD;
  return Math.min(LOW_STOCK_THRESHOLD_MAX, Math.max(0, Math.trunc(value)));
}

function readThreshold(value: string | null): number {
  if (value === null || !/^\d+$/.test(value)) return DEFAULT_LOW_STOCK_THRESHOLD;
  return clampThreshold(Number(value));
}

function readSearch(value: string | null): string {
  return (value ?? "").trim().slice(0, WAREHOUSE_SEARCH_MAX);
}

/** Reads the whole view from the URL; anything invalid falls back to its default. */
export function readWarehouseState(params: URLSearchParams): WarehouseViewState {
  const status = params.get(WAREHOUSE_URL.status);
  const active = params.get(WAREHOUSE_URL.active);
  return {
    tab: params.get(WAREHOUSE_URL.tab) === "dealers" ? "dealers" : "stock",
    threshold: readThreshold(params.get(WAREHOUSE_URL.threshold)),
    dealerId: positiveInt(params.get(WAREHOUSE_URL.dealer)),
    search: readSearch(params.get(WAREHOUSE_URL.search)),
    status: STOCK_STATUS_KEYS.find((key) => STATUS_URL[key] === status) ?? null,
    active: active === "active" || active === "inactive" ? active : null,
    page: positiveInt(params.get(WAREHOUSE_URL.page)) ?? 1,
    pageSize: pageSize(params.get(WAREHOUSE_URL.pageSize)),
    dealerSearch: readSearch(params.get(WAREHOUSE_URL.dealerSearch)),
    dealerPage: positiveInt(params.get(WAREHOUSE_URL.dealerPage)) ?? 1,
    dealerPageSize: pageSize(params.get(WAREHOUSE_URL.dealerPageSize)),
  };
}

/**
 * Applies a change to the URL. Defaults are removed so a clean view has a clean
 * URL. A stock filter change (or a threshold change) goes back to page 1 of the
 * stock list; a dealer search change goes back to page 1 of the dealers list.
 */
export function writeWarehouseState(
  current: URLSearchParams,
  change: Partial<WarehouseViewState>,
): URLSearchParams {
  const next = new URLSearchParams(current);
  const set = (key: string, value: string | null) => {
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
  };
  const has = (key: keyof WarehouseViewState) => key in change;

  if (has("tab")) set(WAREHOUSE_URL.tab, change.tab === "dealers" ? "dealers" : null);
  if (has("threshold")) {
    const value = clampThreshold(change.threshold ?? DEFAULT_LOW_STOCK_THRESHOLD);
    set(WAREHOUSE_URL.threshold, value === DEFAULT_LOW_STOCK_THRESHOLD ? null : String(value));
  }
  if (has("dealerId")) set(WAREHOUSE_URL.dealer, change.dealerId ? String(change.dealerId) : null);
  if (has("search")) set(WAREHOUSE_URL.search, change.search?.trim() || null);
  if (has("status")) set(WAREHOUSE_URL.status, change.status ? STATUS_URL[change.status] : null);
  if (has("active")) set(WAREHOUSE_URL.active, change.active ?? null);
  if (has("pageSize")) {
    set(
      WAREHOUSE_URL.pageSize,
      change.pageSize && change.pageSize !== DEFAULT_WAREHOUSE_PAGE_SIZE
        ? String(change.pageSize)
        : null,
    );
  }
  if (has("dealerSearch")) set(WAREHOUSE_URL.dealerSearch, change.dealerSearch?.trim() || null);
  if (has("dealerPageSize")) {
    set(
      WAREHOUSE_URL.dealerPageSize,
      change.dealerPageSize && change.dealerPageSize !== DEFAULT_WAREHOUSE_PAGE_SIZE
        ? String(change.dealerPageSize)
        : null,
    );
  }

  const stockReset =
    has("threshold") ||
    has("dealerId") ||
    has("search") ||
    has("status") ||
    has("active") ||
    has("pageSize");
  if (stockReset) next.delete(WAREHOUSE_URL.page);
  else if (has("page"))
    set(WAREHOUSE_URL.page, change.page && change.page > 1 ? String(change.page) : null);

  const dealersReset = has("threshold") || has("dealerSearch") || has("dealerPageSize");
  if (dealersReset) next.delete(WAREHOUSE_URL.dealerPage);
  else if (has("dealerPage")) {
    set(
      WAREHOUSE_URL.dealerPage,
      change.dealerPage && change.dealerPage > 1 ? String(change.dealerPage) : null,
    );
  }
  return next;
}

/** Stock filters the admin can clear (the dealer chip and threshold are separate). */
export function hasStockFilters(state: WarehouseViewState): boolean {
  return Boolean(state.search) || state.status !== null || state.active !== null;
}

export function toSummaryParams(state: WarehouseViewState): WarehouseSummaryParams {
  return { dealerId: state.dealerId ?? undefined, lowStockThreshold: state.threshold };
}

export function toStockParams(state: WarehouseViewState): WarehouseStockParams {
  return {
    search: state.search || undefined,
    dealerId: state.dealerId ?? undefined,
    isActive: state.active === null ? undefined : state.active === "active",
    stockStatus: state.status ? STOCK_STATUS[state.status] : undefined,
    lowStockThreshold: state.threshold,
    pageNumber: state.page,
    pageSize: state.pageSize,
  };
}

export function toDealersParams(state: WarehouseViewState): WarehouseDealersParams {
  return {
    search: state.dealerSearch || undefined,
    lowStockThreshold: state.threshold,
    pageNumber: state.dealerPage,
    pageSize: state.dealerPageSize,
  };
}

/** Share of each status in the item count (0..1); all zero when there are no items. */
export function stockShares(
  counts: Record<StockStatusKey, number>,
): Record<StockStatusKey, number> {
  const total = STOCK_STATUS_KEYS.reduce((sum, key) => sum + Math.max(0, counts[key]), 0);
  const share = (key: StockStatusKey) => (total > 0 ? Math.max(0, counts[key]) / total : 0);
  return {
    inStock: share("inStock"),
    lowStock: share("lowStock"),
    outOfStock: share("outOfStock"),
  };
}

/** `updatedAt ?? createdAt`, the "last updated" column. */
export function lastUpdated(item: { createdAt: string; updatedAt: string | null }): string {
  return item.updatedAt ?? item.createdAt;
}
