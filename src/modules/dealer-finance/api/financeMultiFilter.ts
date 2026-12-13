/**
 * Multi-select filters on top of single-value endpoints.
 *
 * The finance guide binds ONE `status` on `/summary`, `/sales`, `/sales/export`,
 * `/trend`, `/top-products` and ONE `type` on `/transactions`. Sending a repeated
 * key to an endpoint that binds a single value would silently keep only the
 * first one (wrong totals with no error), so it is never done. Instead:
 *
 * - no selection, or every value selected → one request without the filter;
 * - one value → one request with it (server paging, unchanged);
 * - several values → one request per value, combined here. The statuses are
 *   disjoint sets of sale lines (and the types disjoint sets of ledger rows), so
 *   money adds up exactly; order counts are recomputed from the rows because one
 *   order can hold lines in different statuses.
 *
 * Lists combined on the client are fetched in full (pages of
 * {@link FETCH_PAGE_SIZE}) and paged locally, capped at {@link MAX_COMBINED_ROWS}
 * like the server export. When the backend accepts arrays (requested in
 * `dealer-finance/backend-requests-accountant-feedback.md`), only this file changes.
 */
import { AppError } from "@shared/types/api";
import { dealerFinanceApi, FINANCE_CONTRACT_ERROR } from "./dealerFinanceApi";
import {
  ACCOUNT_TRANSACTION_TYPE,
  DEALER_SALE_STATUS,
  TOP_PRODUCT_SORT,
  type AccountTransaction,
  type AccountTransactionType,
  type DealerSaleLine,
  type DealerSaleStatus,
  type DealerSalesResult,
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
import { parseCsv, toCsv } from "../lib/csvToXlsx";

export const ALL_SALE_STATUSES: readonly DealerSaleStatus[] = Object.values(DEALER_SALE_STATUS);
export const ALL_TRANSACTION_TYPES: readonly AccountTransactionType[] =
  Object.values(ACCOUNT_TRANSACTION_TYPE);

/** Largest page the client asks for when it needs every row. */
export const FETCH_PAGE_SIZE = 100;
/** Same ceiling as the server CSV export (`DealerFinance.ExportTooLarge`). */
export const MAX_COMBINED_ROWS = 10_000;
/** Products asked per status before merging the top-products ranking. */
const TOP_PRODUCTS_PER_STATUS = 50;

/** Client-side refusal: too many rows to combine; the user should narrow the period. */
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

/** True when the selection needs one request per value. */
export function needsStatusFanOut(filters: FinanceFilters): boolean {
  return normalizeSelection(filters.statuses, ALL_SALE_STATUSES).length > 1;
}

export function needsTypeFanOut(filters: TransactionFilters): boolean {
  return normalizeSelection(filters.types, ALL_TRANSACTION_TYPES).length > 1;
}

/** The single-status requests that together answer `filters`. */
export function wireFilterPlan(filters: FinanceFilters): FinanceWireFilters[] {
  const base: FinanceWireFilters = {
    from: filters.from,
    to: filters.to,
    providerServiceId: filters.providerServiceId,
  };
  const statuses = normalizeSelection(filters.statuses, ALL_SALE_STATUSES);
  return statuses.length === 0 ? [base] : statuses.map((status) => ({ ...base, status }));
}

// ── Generic helpers ──────────────────────────────────────────────────────────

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

export function slicePage<T>(items: T[], pageNumber: number, pageSize: number): FinancePage<T> {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(Math.max(1, pageNumber), totalPages);
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    pageNumber: page,
    pageSize,
    totalCount: items.length,
    totalPages: items.length === 0 ? 0 : totalPages,
  };
}

function newestFirst(a: string, b: string): number {
  return new Date(b).getTime() - new Date(a).getTime();
}

const round2 = (value: number) => Math.round(value * 100) / 100;

// ── Sales ────────────────────────────────────────────────────────────────────

export interface AllSales {
  rows: DealerSaleLine[];
  totals: FinanceTotals;
}

const MONEY_TOTALS = [
  "sales",
  "miqwadFee",
  "yourEarnings",
  "pendingDelivery",
  "earned",
  "paidOut",
  "balanceDue",
] as const;

/**
 * Sums per-status totals. Money and units add up (disjoint lines); order counts
 * are counted from the rows when they are known, since an order can span statuses.
 */
export function combineTotals(parts: FinanceTotals[], rows?: DealerSaleLine[]): FinanceTotals {
  const sum = (pick: (totals: FinanceTotals) => number) =>
    parts.reduce((total, part) => total + pick(part), 0);
  const money = Object.fromEntries(
    MONEY_TOTALS.map((key) => [key, round2(sum((part) => part[key]))]),
  ) as Record<(typeof MONEY_TOTALS)[number], number>;
  const completedKnown = parts.every((part) => part.completedOrders !== null);
  const orders = rows ? new Set(rows.map((row) => row.orderId)).size : sum((p) => p.orders);
  const completedOrders = !completedKnown
    ? null
    : rows
      ? new Set(
          rows
            .filter((row) => row.status !== DEALER_SALE_STATUS.PendingDelivery)
            .map((row) => row.orderId),
        ).size
      : sum((part) => part.completedOrders ?? 0);
  return { ...money, orders, completedOrders, units: sum((part) => part.units) };
}

/** Newest sale first, then the newest line — a stable order across merged requests. */
function compareSales(a: DealerSaleLine, b: DealerSaleLine): number {
  return newestFirst(a.saleDate, b.saleDate) || b.orderItemId - a.orderItemId;
}

/** Every sale line matching `filters` (any number of statuses) with exact totals. */
export async function fetchAllSales(
  scope: FinanceScope,
  filters: FinanceFilters,
  signal?: AbortSignal,
): Promise<AllSales> {
  const parts = await Promise.all(
    wireFilterPlan(filters).map((wire) =>
      fetchEveryPage(async (pageNumber) => {
        const result = await dealerFinanceApi.sales(
          scope,
          wire,
          { pageNumber, pageSize: FETCH_PAGE_SIZE },
          signal,
        );
        return { page: result.sales, extra: result.totals };
      }),
    ),
  );
  const rows = parts.flatMap((part) => part.items);
  if (rows.length > MAX_COMBINED_ROWS) throw tooManyRows();
  rows.sort(compareSales);
  const totals =
    parts.length === 1
      ? parts[0].extra
      : combineTotals(
          parts.map((part) => part.extra),
          rows,
        );
  return { rows, totals };
}

/** A page of combined sales in the same shape as the server's `/sales`. */
export function pageAllSales(
  all: AllSales,
  pageNumber: number,
  pageSize: number,
): DealerSalesResult {
  return { sales: slicePage(all.rows, pageNumber, pageSize), totals: all.totals };
}

export async function fetchSummary(
  scope: FinanceScope,
  filters: FinanceFilters,
  signal?: AbortSignal,
): Promise<FinanceSummary> {
  const plan = wireFilterPlan(filters);
  if (plan.length === 1) return dealerFinanceApi.summary(scope, plan[0], signal);
  const [summaries, all] = await Promise.all([
    Promise.all(plan.map((wire) => dealerFinanceApi.summary(scope, wire, signal))),
    fetchAllSales(scope, filters, signal),
  ]);
  return {
    ...summaries[0],
    totals: combineTotals(
      summaries.map((summary) => summary.totals),
      all.rows,
    ),
  };
}

export async function fetchTrend(
  scope: FinanceScope,
  filters: FinanceFilters,
  groupBy: DealerTrendGrouping,
  signal?: AbortSignal,
): Promise<FinanceTrendPoint[]> {
  const plan = wireFilterPlan(filters);
  const parts = await Promise.all(
    plan.map((wire) => dealerFinanceApi.trend(scope, wire, groupBy, signal)),
  );
  if (parts.length === 1) return parts[0];
  const byPeriod = new Map<number, FinanceTrendPoint>();
  for (const point of parts.flat()) {
    const key = new Date(point.periodStart).getTime();
    const current = byPeriod.get(key);
    byPeriod.set(
      key,
      current
        ? {
            periodStart: current.periodStart,
            sales: round2(current.sales + point.sales),
            earned: round2(current.earned + point.earned),
            pendingDelivery: round2(current.pendingDelivery + point.pendingDelivery),
            units: current.units + point.units,
          }
        : point,
    );
  }
  return [...byPeriod.entries()].sort(([a], [b]) => a - b).map(([, point]) => point);
}

export async function fetchTopProducts(
  scope: FinanceScope,
  filters: FinanceFilters,
  take: number,
  signal?: AbortSignal,
  sortBy: TopProductSort = TOP_PRODUCT_SORT.Earnings,
): Promise<FinanceTopProduct[]> {
  const plan = wireFilterPlan(filters);
  if (plan.length === 1) return dealerFinanceApi.topProducts(scope, plan[0], take, signal, sortBy);
  // Each status's own ranking is read deeper than `take`, then merged: a product
  // that is 6th in two statuses can be 1st overall.
  const parts = await Promise.all(
    plan.map((wire) =>
      dealerFinanceApi.topProducts(
        scope,
        wire,
        Math.max(take, TOP_PRODUCTS_PER_STATUS),
        signal,
        sortBy,
      ),
    ),
  );
  const byProduct = new Map<number, FinanceTopProduct>();
  for (const product of parts.flat()) {
    const current = byProduct.get(product.providerServiceId);
    byProduct.set(
      product.providerServiceId,
      current
        ? {
            ...current,
            productName: current.productName ?? product.productName,
            units: current.units + product.units,
            sales: round2(current.sales + product.sales),
            yourEarnings: round2(current.yourEarnings + product.yourEarnings),
          }
        : product,
    );
  }
  const metric = (product: FinanceTopProduct) =>
    sortBy === TOP_PRODUCT_SORT.Units
      ? product.units
      : sortBy === TOP_PRODUCT_SORT.Sales
        ? product.sales
        : product.yourEarnings;
  return [...byProduct.values()].sort((a, b) => metric(b) - metric(a)).slice(0, take);
}

/**
 * The backend CSV for any number of statuses: one export per status, merged
 * under the first file's header row. Headers must match exactly, otherwise the
 * files are not the same report and nothing is merged.
 */
export async function exportSalesCsv(
  scope: FinanceScope,
  filters: FinanceFilters,
): Promise<FileDownload> {
  const plan = wireFilterPlan(filters);
  if (plan.length === 1) return dealerFinanceApi.exportSales(scope, plan[0]);
  const files = await Promise.all(plan.map((wire) => dealerFinanceApi.exportSales(scope, wire)));
  const tables = await Promise.all(files.map(async (file) => parseCsv(await file.blob.text())));
  const header = tables[0][0] ?? [];
  const body: string[][] = [];
  for (const table of tables) {
    if (table.length === 0) continue;
    if (table[0].join("\u0000") !== header.join("\u0000")) throw headerMismatch();
    body.push(...table.slice(1));
  }
  if (body.length > MAX_COMBINED_ROWS) throw tooManyRows();
  // BOM keeps Excel reading the Arabic text as UTF-8, like the server file.
  const blob = new Blob(["﻿", toCsv([header, ...body])], { type: "text/csv;charset=utf-8" });
  return { blob, fileName: files[0].fileName };
}

function headerMismatch(): AppError {
  // Different headers mean the server changed the report between requests.
  return new AppError("", FINANCE_CONTRACT_ERROR);
}

// ── Transactions ─────────────────────────────────────────────────────────────

function compareTransactions(a: AccountTransaction, b: AccountTransaction): number {
  return newestFirst(a.effectiveAt, b.effectiveAt) || b.id - a.id;
}

/** Every ledger row matching `filters` (any number of types), newest first. */
export async function fetchAllTransactions(
  scope: FinanceScope,
  filters: TransactionFilters,
  signal?: AbortSignal,
): Promise<AccountTransaction[]> {
  const types = normalizeSelection(filters.types, ALL_TRANSACTION_TYPES);
  const plan: (AccountTransactionType | undefined)[] = types.length === 0 ? [undefined] : types;
  const parts = await Promise.all(
    plan.map((type) =>
      fetchEveryPage(async (pageNumber) => ({
        page: await dealerFinanceApi.transactions(
          scope,
          { from: filters.from, to: filters.to, type, pageNumber, pageSize: FETCH_PAGE_SIZE },
          signal,
        ),
        extra: null,
      })),
    ),
  );
  const rows = parts.flatMap((part) => part.items);
  if (rows.length > MAX_COMBINED_ROWS) throw tooManyRows();
  return rows.sort(compareTransactions);
}
