/**
 * @file notificationRefresh.ts
 *
 * Which TanStack Query caches go stale when a hub event arrives (or after a
 * re-connection, when events may have been missed — reference §1.1 / §3.4).
 * Invalidation only refetches queries that are currently on screen, so the
 * open tow queue / order workspace / part-requests list re-render from the
 * server, never from the event payload (no optimistic state).
 */
import type { QueryKey } from "@tanstack/react-query";
import { adminKeys } from "@modules/admin/hooks/useAdminQueries";
import { orderKeys } from "@modules/orders/hooks/useOrdersQueries";
import { salvageOrderKeys } from "@modules/scrap/hooks/useSalvageOrders";
import { scrapKeys } from "@modules/scrap/hooks/useScrapQueries";
import type { LiveNotificationAudience, NotificationKind } from "../types";
import { DRIVER_CHANGING_KINDS } from "./notificationEvents";

const ORDER_LISTS: QueryKey = [...orderKeys.all, "list"];
const DRIVER_LISTS: QueryKey = [...adminKeys.all, "users"];

/** Keys to refresh for one tow / salvage order event. */
export function keysForOrderEvent(
  orderType: "tow" | "salvage",
  orderId: string | undefined,
  kind?: NotificationKind,
): QueryKey[] {
  if (orderType === "salvage") {
    return [salvageOrderKeys.all, scrapKeys.stats()];
  }
  const keys: QueryKey[] = [ORDER_LISTS, adminKeys.dashboardStats()];
  if (orderId) keys.push(orderKeys.detail(orderId));
  if (kind && DRIVER_CHANGING_KINDS.has(kind)) keys.push(DRIVER_LISTS);
  return keys;
}

/** Everything a dashboard shows that hub events could have changed. */
export function keysAfterReconnect(audience: LiveNotificationAudience): QueryKey[] {
  switch (audience) {
    case "admin":
      return [orderKeys.all, adminKeys.dashboardStats(), DRIVER_LISTS];
    case "scrap":
      return [salvageOrderKeys.all, scrapKeys.stats()];
    default:
      return [];
  }
}
