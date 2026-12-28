/**
 * @file orderStatusCounts.ts
 * @description Orders per status under the current filters. `GET /Orders` has no
 * counts endpoint, so each figure is the `totalCount` of the list filtered by
 * that status (one row per request, the rows themselves are not used).
 */
import { ordersApi, type OrdersListParams } from "../api/ordersApi";
import type { OrderStatus } from "../types";
import { ORDER_STATUS_OPTIONS, orderStatusToNumber } from "./orderEnums";

export type OrderStatusCounts = Record<OrderStatus, number>;

/** The filters that change the counts; paging and sorting do not. */
export type OrderCountFilters = Pick<
  OrdersListParams,
  "filterBy" | "filterValue" | "dateFilterBy" | "fromDate" | "toDate" | "orderType"
>;

export async function fetchOrderStatusCounts(
  filters: OrderCountFilters,
  signal?: AbortSignal,
): Promise<OrderStatusCounts> {
  const entries = await Promise.all(
    ORDER_STATUS_OPTIONS.map(async (status) => {
      const page = await ordersApi.list(
        { ...filters, status: orderStatusToNumber(status), pageNumber: 1, pageSize: 1 },
        signal,
      );
      return [status, page.total] as const;
    }),
  );
  return Object.fromEntries(entries) as OrderStatusCounts;
}
