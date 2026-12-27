import type { OrdersReadPage, RawOrder } from "@modules/orders/api/ordersApi";

/**
 * The list total, only when the server really applied both filters. An ignored
 * filter would return every order, so a mismatched row is an error, not a count.
 */
export function countMatchingOrders(
  page: OrdersReadPage<Pick<RawOrder, "orderType" | "status">>,
  orderType: number,
  status: number,
): number {
  const filtered = page.items.every((row) => row.orderType === orderType && row.status === status);
  if (!page.serverPaginated || !filtered) throw new Error("Order filters were not applied");
  return page.total;
}
