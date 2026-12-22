import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { retryTransient } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { incomesApi } from "../api/incomesApi";
import type { IncomesParams } from "../types";

/** Silent query for the admin Revenues page; `enabled` is off for an invalid period. */
export function useIncomesQuery(params: IncomesParams, enabled: boolean) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return useQuery({
    queryKey: ["incomes", userId ?? "anonymous", params],
    queryFn: ({ signal }) => incomesApi.list(params, signal),
    enabled,
    placeholderData: keepPreviousData,
    retry: retryTransient,
  });
}
