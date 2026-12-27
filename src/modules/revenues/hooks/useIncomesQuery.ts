import { keepPreviousData, queryOptions, useQueries, useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { retryTransient } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { incomesApi } from "../api/incomesApi";
import { isPeriodUnconfirmed, recentMonths, toIncomesParams } from "../lib/revenuesView";
import type { IncomesParams } from "../types";

function incomesOptions(userId: string | number | undefined, params: IncomesParams) {
  return queryOptions({
    queryKey: ["incomes", userId ?? "anonymous", params],
    queryFn: ({ signal }) => incomesApi.list(params, signal),
    retry: retryTransient,
  });
}

/** Silent query for the admin Revenues page; `enabled` is off for an invalid period. */
export function useIncomesQuery(params: IncomesParams, enabled: boolean) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return useQuery({
    ...incomesOptions(userId, params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/**
 * Net profit per month for the last `count` months. The API has no time
 * series, so this is one request per month; they share the Revenues page
 * cache. A month whose period the server did not confirm counts as failed:
 * its total may cover all time.
 */
export function useMonthlyIncomesQuery(count: number) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  const months = recentMonths(count);
  return useQueries({
    queries: months.map((range) =>
      incomesOptions(userId, toIncomesParams({ ...range, categories: [] })),
    ),
    combine: (results) => {
      const points = results.map(({ data }, index) => ({
        month: months[index].month,
        value: data && !isPeriodUnconfirmed(months[index], data) ? data.totalNetProfit : null,
      }));
      return {
        points,
        current: { ...months[count - 1], value: points[count - 1].value },
        isPending: results.some((result) => result.isPending),
        isCurrentPending: results[count - 1].isPending,
        refetch: () => results.forEach((result) => void result.refetch()),
      };
    },
  });
}
