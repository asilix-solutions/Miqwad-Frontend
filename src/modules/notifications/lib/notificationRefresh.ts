/**
 * @file notificationRefresh.ts
 *
 * Which TanStack Query caches go stale when a hub event arrives (or after a
 * re-connection, when events may have been missed — reference §1.1 / §3.4).
 * Invalidation only refetches queries that are currently on screen, so the
 * open list / detail re-renders from the server, never from the event
 * payload (no optimistic state).
 */
import type { QueryKey } from "@tanstack/react-query";
import { adminKeys } from "@modules/admin/hooks/useAdminQueries";
import { dealerKeys } from "@modules/dealer/hooks/useDealerQueries";
import { dealerFinanceKeys } from "@modules/dealer-finance/hooks/useDealerFinanceQueries";
import { dealerInvoiceKeys } from "@modules/invoices/hooks/useDealerInvoicesQueries";
import { orderKeys } from "@modules/orders/hooks/useOrdersQueries";
import { profileKeys } from "@modules/profile/hooks/useProfileQueries";
import { salvageOrderKeys } from "@modules/scrap/hooks/useSalvageOrders";
import { scrapPartsKeys } from "@modules/scrap/hooks/useScrapPartsQueries";
import { scrapKeys } from "@modules/scrap/hooks/useScrapQueries";
import { serviceEntityKeys } from "@modules/services/hooks/useServicesAdminQueries";
import { myProviderSubscriptionKeys } from "@modules/subscriptions/hooks/useSubscriptionQueries";
import type { LiveNotificationAudience, NotificationKind } from "../types";
import { DRIVER_CHANGING_KINDS, type RefreshScope } from "./notificationEvents";

const ORDER_LISTS: QueryKey = [...orderKeys.all, "list"];
const DRIVER_LISTS: QueryKey = [...adminKeys.all, "users"];
const PROVIDER_LISTS: QueryKey = [...adminKeys.all, "providers"];
/** useDealerDashboardQuery keys: ["dealer", "dashboard", …]. */
const DEALER_DASHBOARD: QueryKey = [...dealerKeys.all, "dashboard"];
const DEALER_ORDER_LISTS: QueryKey = [...dealerKeys.orders.all(), "list"];

/** Screens that show a catalogue name: own products, discounts and the name picker. */
const DEALER_NAMES: QueryKey[] = [
  dealerKeys.products.all(),
  dealerKeys.offers.all(),
  dealerKeys.serviceCatalog(),
];

/** Keys to refresh after one event of `scope`. */
export function keysForEvent(
  scope: RefreshScope,
  orderId: string | undefined,
  kind?: NotificationKind,
): QueryKey[] {
  switch (scope) {
    case "tow": {
      const keys: QueryKey[] = [ORDER_LISTS, adminKeys.dashboardStats()];
      if (orderId) keys.push(orderKeys.detail(orderId));
      if (kind && DRIVER_CHANGING_KINDS.has(kind)) keys.push(DRIVER_LISTS);
      return keys;
    }
    case "spareParts": {
      const keys: QueryKey[] = [ORDER_LISTS, adminKeys.dashboardStats()];
      if (orderId) keys.push(orderKeys.detail(orderId));
      return keys;
    }
    case "salvage":
      return [salvageOrderKeys.all, scrapKeys.stats()];
    case "dealerOrder":
      return [dealerKeys.orders.all(), DEALER_DASHBOARD];
    case "dealerOrderDeleted":
      // The detail can no longer be loaded (§2.14) → lists only.
      return [DEALER_ORDER_LISTS, DEALER_DASHBOARD];
    case "dealerInvoice":
      return [dealerInvoiceKeys.all, dealerFinanceKeys.all, DEALER_DASHBOARD];
    case "dealerPayout":
      return [dealerFinanceKeys.all, DEALER_DASHBOARD];
    case "subscription":
      return [myProviderSubscriptionKeys.all];
    case "rating":
      return [profileKeys.all];
    case "registration":
      return [DRIVER_LISTS, PROVIDER_LISTS, adminKeys.dashboardStats()];
    case "catalogName":
      return [...DEALER_NAMES, scrapPartsKeys.all, serviceEntityKeys.all];
    case "none":
      return [];
  }
}

/** Everything a dashboard shows that hub events could have changed. */
export function keysAfterReconnect(audience: LiveNotificationAudience): QueryKey[] {
  switch (audience) {
    case "admin":
      return [orderKeys.all, adminKeys.dashboardStats(), DRIVER_LISTS, PROVIDER_LISTS];
    case "dealer":
      return [
        dealerKeys.orders.all(),
        DEALER_DASHBOARD,
        dealerInvoiceKeys.all,
        dealerFinanceKeys.all,
        ...DEALER_NAMES,
      ];
    case "scrap":
      return [
        salvageOrderKeys.all,
        scrapKeys.stats(),
        scrapPartsKeys.all,
        myProviderSubscriptionKeys.all,
      ];
    case "workshop":
      return [myProviderSubscriptionKeys.all];
  }
}
