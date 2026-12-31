/**
 * Reads/writes of a dealer's Miqwad commission (a dealer only reads their own). The query is silent
 * (toasts live in components). The write is never retried automatically; on
 * success the cache takes the server's record at once, then every finance
 * query is re-read (the dealer's summary also reports the current rate).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { commercialRatesApi } from "../api/commercialRatesApi";
import type { UpsertCommercialRateInput } from "../types";
import { dealerFinanceKeys } from "./useDealerFinanceQueries";
import { retryTransient } from "./useSuppliersQueries";

function commercialRateKey(userId: string | undefined, dealerId: number) {
  return [...dealerFinanceKeys.all, userId ?? "anonymous", "commercialRate", dealerId] as const;
}

export function useDealerCommercialRateRecordQuery(dealerId: number, enabled = true) {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return useQuery({
    queryKey: commercialRateKey(userId, dealerId),
    queryFn: ({ signal }) => commercialRatesApi.getForDealer(dealerId, signal),
    enabled,
    retry: retryTransient,
  });
}

export function useUpsertCommercialRateMutation() {
  const queryClient = useQueryClient();
  const userId = useAppSelector((state) => state.auth.user?.id);
  return useMutation({
    mutationFn: (input: UpsertCommercialRateInput) => commercialRatesApi.upsertForDealer(input),
    onSuccess: (result, input) => {
      queryClient.setQueryData(commercialRateKey(userId, input.dealerId), result.rate);
    },
    // Also after an uncertain failure: re-read instead of guessing the outcome.
    onSettled: () => queryClient.invalidateQueries({ queryKey: dealerFinanceKeys.all }),
  });
}
