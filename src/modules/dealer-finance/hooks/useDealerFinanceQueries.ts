/**
 * Silent TanStack Query hooks for dealer finance; toasts live in components.
 * Keys are scoped by viewer (dealer vs admin+dealerId) so an Admin switching
 * dealers can never see a cached figure from another dealer.
 */
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { dealerFinanceApi } from "../api/dealerFinanceApi";
import {
  fetchAllSales,
  fetchAllTransactions,
  fetchSummary,
  fetchTopProducts,
  fetchTrend,
  needsStatusFanOut,
  needsTypeFanOut,
  normalizeSelection,
  ALL_SALE_STATUSES,
  ALL_TRANSACTION_TYPES,
  pageAllSales,
  slicePage,
} from "../api/financeMultiFilter";
import { previousApiDay } from "../lib/financePeriods";
import type {
  DealerTrendGrouping,
  FinanceFilters,
  FinanceScope,
  PayoutListParams,
  TransactionFilters,
} from "../types";

/**
 * Query-key form of the filters: the same selection in any click order (or
 * "all" vs nothing selected) must hit the same cache entry.
 */
function filtersKey(filters: FinanceFilters) {
  return {
    from: filters.from ?? null,
    to: filters.to ?? null,
    statuses: normalizeSelection(filters.statuses, ALL_SALE_STATUSES),
    providerServiceId: filters.providerServiceId ?? null,
  };
}

function scopeKey(scope: FinanceScope): string {
  return scope.kind === "admin" ? `admin:${scope.dealerId}` : "dealer";
}

export const dealerFinanceKeys = {
  all: ["dealerFinance"] as const,
  scope: (scope: FinanceScope, userId: string | undefined) =>
    [...dealerFinanceKeys.all, userId ?? "anonymous", scopeKey(scope)] as const,
  suppliers: (userId: string | undefined) =>
    [...dealerFinanceKeys.all, userId ?? "anonymous", "suppliers"] as const,
};

function useScopeKey(scope: FinanceScope) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return dealerFinanceKeys.scope(scope, userId);
}

export function useDealerBalanceQuery(scope: FinanceScope, enabled = true) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "balance"],
    queryFn: ({ signal }) => dealerFinanceApi.balance(scope, signal),
    enabled,
  });
}

export function useDealerSummaryQuery(
  scope: FinanceScope,
  filters: FinanceFilters,
  enabled = true,
) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "summary", filtersKey(filters)],
    queryFn: ({ signal }) => fetchSummary(scope, filters, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useDealerSalesQuery(
  scope: FinanceScope,
  filters: FinanceFilters,
  page: { pageNumber: number; pageSize: number },
  enabled = true,
) {
  const key = useScopeKey(scope);
  // Several statuses: every matching line is read once, then paged locally, so
  // changing pages costs no request. One status or none: server paging.
  const combined = needsStatusFanOut(filters);
  const serverPage = useQuery({
    queryKey: [...key, "sales", filtersKey(filters), page.pageNumber, page.pageSize],
    queryFn: ({ signal }) =>
      dealerFinanceApi.sales(
        scope,
        {
          from: filters.from,
          to: filters.to,
          status: normalizeSelection(filters.statuses, ALL_SALE_STATUSES)[0],
          providerServiceId: filters.providerServiceId,
        },
        page,
        signal,
      ),
    enabled: enabled && !combined,
    placeholderData: keepPreviousData,
  });
  const localPage = useQuery({
    queryKey: [...key, "salesAll", filtersKey(filters)],
    queryFn: ({ signal }) => fetchAllSales(scope, filters, signal),
    select: (all) => pageAllSales(all, page.pageNumber, page.pageSize),
    enabled: enabled && combined,
    placeholderData: keepPreviousData,
  });
  return combined ? localPage : serverPage;
}

/** Every sale line for the filters (exports); fetched on demand, not on render. */
export function useFetchAllSales(scope: FinanceScope) {
  const queryClient = useQueryClient();
  const key = useScopeKey(scope);
  return (filters: FinanceFilters) =>
    queryClient.fetchQuery({
      queryKey: [...key, "salesAll", filtersKey(filters)],
      queryFn: ({ signal }) => fetchAllSales(scope, filters, signal),
      staleTime: 30_000,
    });
}

export function useDealerSaleDetailQuery(scope: FinanceScope, orderItemId: number | null) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "saleDetail", orderItemId],
    queryFn: ({ signal }) => dealerFinanceApi.saleDetail(scope, orderItemId ?? 0, signal),
    enabled: orderItemId !== null,
    retry: false,
  });
}

export function useDealerTrendQuery(
  scope: FinanceScope,
  filters: FinanceFilters,
  groupBy: DealerTrendGrouping,
  enabled = true,
) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "trend", filtersKey(filters), groupBy],
    queryFn: ({ signal }) => fetchTrend(scope, filters, groupBy, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useDealerTopProductsQuery(
  scope: FinanceScope,
  filters: FinanceFilters,
  take = 5,
  enabled = true,
) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "topProducts", filtersKey(filters), take],
    queryFn: ({ signal }) => fetchTopProducts(scope, filters, take, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useDealerStatementQuery(
  scope: FinanceScope,
  period: { year: number; month: number } | null,
) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "statement", period?.year, period?.month],
    queryFn: ({ signal }) =>
      dealerFinanceApi.statement(scope, period ?? { year: 0, month: 0 }, signal),
    enabled: period !== null,
  });
}

export function useDealerPayoutsQuery(
  scope: FinanceScope,
  params: PayoutListParams,
  enabled = true,
) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "payouts", params],
    queryFn: ({ signal }) => dealerFinanceApi.payouts(scope, params, signal),
    enabled,
    placeholderData: keepPreviousData,
  });
}

function transactionFiltersKey(filters: TransactionFilters) {
  return {
    from: filters.from ?? null,
    to: filters.to ?? null,
    types: normalizeSelection(filters.types, ALL_TRANSACTION_TYPES),
  };
}

export function useAccountTransactionsQuery(
  scope: FinanceScope,
  filters: TransactionFilters,
  page: { pageNumber: number; pageSize: number },
  enabled = true,
) {
  const key = useScopeKey(scope);
  const combined = needsTypeFanOut(filters);
  const serverPage = useQuery({
    queryKey: [...key, "transactions", transactionFiltersKey(filters), page],
    queryFn: ({ signal }) =>
      dealerFinanceApi.transactions(
        scope,
        {
          from: filters.from,
          to: filters.to,
          type: normalizeSelection(filters.types, ALL_TRANSACTION_TYPES)[0],
          ...page,
        },
        signal,
      ),
    enabled: enabled && !combined,
    placeholderData: keepPreviousData,
  });
  const localPage = useQuery({
    queryKey: [...key, "transactionsAll", transactionFiltersKey(filters)],
    queryFn: ({ signal }) => fetchAllTransactions(scope, filters, signal),
    select: (rows) => slicePage(rows, page.pageNumber, page.pageSize),
    enabled: enabled && combined,
    placeholderData: keepPreviousData,
  });
  return combined ? localPage : serverPage;
}

/** Every ledger row for the filters (exports); fetched on demand. */
export function useFetchAllTransactions(scope: FinanceScope) {
  const queryClient = useQueryClient();
  const key = useScopeKey(scope);
  return (filters: TransactionFilters) =>
    queryClient.fetchQuery({
      queryKey: [...key, "transactionsAll", transactionFiltersKey(filters)],
      queryFn: ({ signal }) => fetchAllTransactions(scope, filters, signal),
      staleTime: 30_000,
    });
}

/**
 * Opening (end of the day before `from`) and closing (end of `to`) balances of
 * a period, from the ledger itself. With no `from`, the opening balance is 0.
 */
export function useAccountPeriodBalancesQuery(
  scope: FinanceScope,
  period: { from?: string; to?: string },
  enabled = true,
) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "periodBalances", period.from, period.to],
    queryFn: async ({ signal }) => {
      const openingDay = period.from ? previousApiDay(period.from) : null;
      const [opening, closing] = await Promise.all([
        openingDay ? dealerFinanceApi.balanceAsOf(scope, openingDay, signal) : Promise.resolve(0),
        dealerFinanceApi.balanceAsOf(scope, period.to, signal),
      ]);
      return { opening, closing };
    },
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useDealerPayoutDetailQuery(scope: FinanceScope, payoutId: number | null) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "payoutDetail", payoutId],
    queryFn: ({ signal }) => dealerFinanceApi.payoutDetail(scope, payoutId ?? 0, signal),
    enabled: payoutId !== null,
    retry: false,
  });
}
