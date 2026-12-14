import { useQuery } from "@tanstack/react-query";
import { orderListOptions, orderDetailOptions } from "@modules/orders/hooks/useOrdersQueries";
import { adaptTowTruck, adaptTowTruckPage } from "../lib/towTruckModel";
import type { QueueRequestFilters } from "../lib/queueFilters";

export const TOW_PAGE_SIZE = 20;
/**
 * One page of tow orders. Every filter is applied by the backend so totals and
 * pagination stay correct (see lib/queueFilters.ts).
 */
export function useTowTruckQueue(page: number, filters: QueueRequestFilters, serviceType?: number) {
  const listParams = {
    orderType: 3,
    pageNumber: page,
    pageSize: TOW_PAGE_SIZE,
    sortBy: "createdAt",
    serviceType,
    ...filters,
  };

  return useQuery({
    ...orderListOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      // Pending query changes do not temporarily display results from a different service type
      const prevParams = previousQuery?.queryKey?.[2] as typeof listParams | undefined;
      if (prevParams?.serviceType !== serviceType) {
        return undefined;
      }
      return previousData;
    },
    select: (data) => {
      const result = adaptTowTruckPage(data);
      if (result.page !== page) throw new Error("Mismatched page response");
      return result;
    },
    staleTime: 0,
  });
}
export function useTowTruckDetail(id: string | undefined) {
  return useQuery({
    ...orderDetailOptions(id ?? ""),
    enabled: !!id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id)),
    select: (raw) => {
      const order = adaptTowTruck(raw);
      if (order.id !== id) throw new Error("Mismatched order identity");
      return order;
    },
    staleTime: 0,
    // No list-derived detail placeholder: only a response for this ID is shown.
  });
}
