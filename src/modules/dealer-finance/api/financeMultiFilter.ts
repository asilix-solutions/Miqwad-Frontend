/**
 * Multi-select finance filters.
 *
 * Since the backend list-filter update (2026-12-14) `/summary`, `/sales`,
 * `/sales/export`, `/trend` and `/top-products` take several `Statuses` and
 * `/transactions` several `Types` (repeated keys, "any of" match; the old
 * singular `status` / `type` are silently ignored). So every selection is ONE
 * request and the server's totals, paging and ranking are used as they are.
 *
 * Only the exports still read every row (pages of {@link FETCH_PAGE_SIZE}),
 * capped at {@link MAX_COMBINED_ROWS} like the server export.
 */
import { AppError } from "@shared/types/api";
import { dealerFinanceApi } from "./dealerFinanceApi";
import {
  ACCOUNT_TRANSACTION_TYPE,
  DEALER_SALE_STATUS,
  TOP_PRODUCT_SORT,
  type AccountTransaction,
  type AccountTransactionType,
  type DealerSaleLine,
  type DealerSaleStatus,
  type DealerTrendGrouping,
  type FileDownload,
  type FinanceFilters,
  type FinancePage,
  type FinanceScope,
  type FinanceSummary,
  type FinanceTopProduct,
  type FinanceTotals,
  type FinanceTrendPoint,
  type FinanceWireFilters,
  type TopProductSort,
  type TransactionFilters,
} from "../types";

export const ALL_SALE_STATUSES: readonly DealerSaleStatus[] = Object.values(DEALER_SALE_STATUS);
export const ALL_TRANSACTION_TYPES: readonly AccountTransactionType[] =
  Object.values(ACCOUNT_TRANSACTION_TYPE);

/** Largest page the client asks for when it needs every row. */
export const FETCH_PAGE_SIZE = 100;
/** Same ceiling as the server CSV export (`DealerFinance.ExportTooLarge`). */
export const MAX_COMBINED_ROWS = 10_000;

/** Client-side refusal: too many rows to read; the user should narrow the period. */
export const FINANCE_TOO_MANY_ROWS = "DEALER_FINANCE_TOO_MANY_ROWS";

function tooManyRows(): AppError {
  return new AppError("", FINANCE_TOO_MANY_ROWS);
}

/**
 * Unique, sorted selection; `[]` when nothing or everything is selected
 * (both mean "no filter").
 */
export function normalizeSelection<T extends number>(
  values: readonly T[] | undefined,
  all: readonly T[],
): T[] {
  const unique = [...new Set(values ?? [])].filter((value) => all.includes(value));
  unique.sort((a, b) => a - b);
  return unique.length === all.length ? [] : unique;
}

/** The one request that answers `filters` (any number of statuses). */
export function toWireFilters(filters: FinanceFilters): FinanceWireFilters {
  return {
    from: filters.from,
    to: filters.to,
    statuses: normalizeSelection(filters.statuses, ALL_SALE_STATUSES),
    providerServiceId: filters.providerServiceId,
  };
}

/** The `Types` to send for `filters` (`[]` = every type). */
export function toWireTypes(filters: TransactionFilters): AccountTransactionType[] {
  return normalizeSelection(filters.types, ALL_TRANSACTION_TYPES);
}

/** Reads every page of a paged endpoint, refusing more than the row ceiling. */
async function fetchEveryPage<T, Extra>(
  fetchPage: (pageNumber: number) => Promise<{ page: FinancePage<T>; extra: Extra }>,
): Promise<{ items: T[]; extra: Extra }> {
  const first = await fetchPage(1);
  if (first.page.totalCount > MAX_COMBINED_ROWS) throw tooManyRows();
  const items = [...first.page.items];
  for (let pageNumber = 2; pageNumber <= first.page.totalPages; pageNumber++) {
    const next = await fetchPage(pageNumber);
    items.push(...next.page.items);
  }
  return { items, extra: first.extra };
}

// ── Sales ────────────────────────────────────────────────────────────────────

export interface AllSales {
  rows: DealerSaleLine[];
  totals: FinanceTotals;
}

/** Every sale line matching `filters` with the server's totals (PDF export). */
export async function fetchAllSales(
  scope: FinanceScope,
  filters: FinanceFilters,
  signal?: AbortSignal,
): Promise<AllSales> {
  const wire = toWireFilters(filters);
  const { items, extra } = await fetchEveryPage(async (pageNumber) => {
    const result = await dealerFinanceApi.sales(
      scope,
      wire,
      { pageNumber, pageSize: FETCH_PAGE_SIZE },
      signal,
    );
    return { page: result.sales, extra: result.totals };
  });
  return { rows: items, totals: extra };
}

export function fetchSummary(
  scope: FinanceScope,
  filters: FinanceFilters,
  signal?: AbortSignal,
): Promise<FinanceSummary> {
  return dealerFinanceApi.summary(scope, toWireFilters(filters), signal);
}

export function fetchTrend(
  scope: FinanceScope,
  filters: FinanceFilters,
  groupBy: DealerTrendGrouping,
  signal?: AbortSignal,
): Promise<FinanceTrendPoint[]> {
  return dealerFinanceApi.trend(scope, toWireFilters(filters), groupBy, signal);
}

export function fetchTopProducts(
  scope: FinanceScope,
  filters: FinanceFilters,
  take: number,
  signal?: AbortSignal,
  sortBy: TopProductSort = TOP_PRODUCT_SORT.Earnings,
): Promise<FinanceTopProduct[]> {
  return dealerFinanceApi.topProducts(scope, toWireFilters(filters), take, signal, sortBy);
}

/** The backend CSV for the selection, as the server builds it. */
export function exportSalesCsv(
  scope: FinanceScope,
  filters: FinanceFilters,
): Promise<FileDownload> {
  return dealerFinanceApi.exportSales(scope, toWireFilters(filters));
}

// ── Transactions ─────────────────────────────────────────────────────────────

/** Every ledger row matching `filters` (any number of types), newest first (export). */
export async function fetchAllTransactions(
  scope: FinanceScope,
  filters: TransactionFilters,
  signal?: AbortSignal,
): Promise<AccountTransaction[]> {
  const types = toWireTypes(filters);
  const { items } = await fetchEveryPage(async (pageNumber) => ({
    page: await dealerFinanceApi.transactions(
      scope,
      { from: filters.from, to: filters.to, types, pageNumber, pageSize: FETCH_PAGE_SIZE },
      signal,
    ),
    extra: null,
  }));
  return items;
}
