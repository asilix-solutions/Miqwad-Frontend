/**
 * Silent TanStack Query hooks for dealer finance; toasts live in components.
 * Keys are scoped by viewer (dealer vs admin+dealerId) so an Admin switching
 * dealers can never see a cached figure from another dealer.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { dealerFinanceApi } from "../api/dealerFinanceApi";
import { previousApiDay } from "../lib/financePeriods";
import type {
  DealerTrendGrouping,
  FinanceFilters,
  FinanceScope,
  PayoutListParams,
  TransactionListParams,
} from "../types";

function scopeKey(scope: FinanceScope): string {
  return scope.kind === "admin" ? `admin:${scope.dealerId}` : "dealer";
}

export const dealerFinanceKeys = {
  all: ["dealerFinance"] as const,
  scope: (scope: FinanceScope, userId: string | undefined) =>
    [...dealerFinanceKeys.all, userId ?? "anonymous", scopeKey(scope)] as const,
  dealersToPay: (userId: string | undefined, page: number, pageSize: number) =>
    [...dealerFinanceKeys.all, userId ?? "anonymous", "dealersToPay", page, pageSize] as const,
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
    queryKey: [...key, "summary", filters],
    queryFn: ({ signal }) => dealerFinanceApi.summary(scope, filters, signal),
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
  return useQuery({
    queryKey: [...key, "sales", filters, page.pageNumber, page.pageSize],
    queryFn: ({ signal }) => dealerFinanceApi.sales(scope, filters, page, signal),
    enabled,
    placeholderData: keepPreviousData,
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
    queryKey: [...key, "trend", filters, groupBy],
    queryFn: ({ signal }) => dealerFinanceApi.trend(scope, filters, groupBy, signal),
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
    queryKey: [...key, "topProducts", filters, take],
    queryFn: ({ signal }) => dealerFinanceApi.topProducts(scope, filters, take, signal),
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

export function useAccountTransactionsQuery(
  scope: FinanceScope,
  params: TransactionListParams,
  enabled = true,
) {
  const key = useScopeKey(scope);
  return useQuery({
    queryKey: [...key, "transactions", params],
    queryFn: ({ signal }) => dealerFinanceApi.transactions(scope, params, signal),
    enabled,
    placeholderData: keepPreviousData,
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

/** Admin only. */
export function useDealersToPayQuery(page: number, pageSize: number) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return useQuery({
    queryKey: dealerFinanceKeys.dealersToPay(userId, page, pageSize),
    queryFn: ({ signal }) => dealerFinanceApi.dealersToPay({ pageNumber: page, pageSize }, signal),
    placeholderData: keepPreviousData,
  });
}
