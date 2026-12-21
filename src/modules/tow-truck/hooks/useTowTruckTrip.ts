/**
 * The order's current trip and the admin "cancel trip" write. The query is
 * silent; feedback lives in the dialog. The write is never retried
 * automatically; it re-reads the order and the trip whatever the outcome.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { orderKeys } from "@modules/orders/hooks/useOrdersQueries";
import { tripsApi } from "../api/tripsApi";

export const towTripKeys = {
  all: ["tow-truck-trip"] as const,
  byOrder: (actor: string, orderId: string) => [...towTripKeys.all, actor, orderId] as const,
};

export function useOrderTripQuery(orderId: string, enabled: boolean) {
  const actor = useAppSelector((state) => state.auth.user?.id) ?? "";
  return useQuery({
    queryKey: towTripKeys.byOrder(actor, orderId),
    queryFn: ({ signal }) => tripsApi.getByOrder(orderId, signal),
    enabled: enabled && !!actor && !!orderId,
    retry: false,
  });
}

export function useCancelTripMutation(orderId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tripId, cancelNote }: { tripId: number; cancelNote: string }) =>
      tripsApi.cancel(tripId, cancelNote),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: towTripKeys.all }),
        queryClient.invalidateQueries({ queryKey: orderKeys.detail(orderId) }),
        queryClient.invalidateQueries({ queryKey: [...orderKeys.all, "list"] }),
      ]);
    },
  });
}
