import { useQuery } from "@tanstack/react-query";
import { orderListOptions } from "@modules/orders/hooks/useOrdersQueries";
import { orderStatusToNumber, orderTypeToNumber } from "@modules/orders/lib/orderEnums";
import type { OrderType } from "@modules/orders/types";
import { countMatchingOrders } from "../lib/dashboardCounts";

/** How many orders of one type are still waiting, read from the list total (one row is fetched). */
export function useWaitingOrdersCount(type: OrderType) {
  const orderType = orderTypeToNumber(type);
  const status = orderStatusToNumber("InWaiting");
  return useQuery({
    ...orderListOptions({ pageNumber: 1, pageSize: 1, orderType, status }),
    select: (page) => countMatchingOrders(page, orderType, status),
  });
}
