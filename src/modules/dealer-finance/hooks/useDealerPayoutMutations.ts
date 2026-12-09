/**
 * Admin payout writes. No optimistic updates: after the server confirms, every
 * finance query (balance, sales, payouts, transactions, statement, dealers-to-pay) is
 * invalidated and re-read, because a payout moves money across all of them.
 * No automatic retries (mutations default to none; transport disables replay).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { dealerFinanceApi } from "../api/dealerFinanceApi";
import { dealerFinanceKeys } from "./useDealerFinanceQueries";
import type { CreatePayoutInput } from "../types";

export function useCreatePayoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePayoutInput) => dealerFinanceApi.createPayout(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: dealerFinanceKeys.all }),
  });
}

export function useVoidPayoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { payoutId: number; reason: string }) => dealerFinanceApi.voidPayout(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: dealerFinanceKeys.all }),
  });
}
