/**
 * @file useDealerQueries.ts
 *
 * Dealer React Query hooks. Hooks are silent — toasts live in UI components.
 * Orders are server-state via TanStack Query only (no Redux slice) and hit
 * the LIVE `/api/Orders`; the raw payload is mapped through
 * `lib/orderAdapter.ts` before it reaches components.
 */
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { dealerApi } from "../api/dealerApi";
import { adaptRawOrder, adaptRawOrderDetail } from "../lib/orderAdapter";
import { providerServicesApi, adaptProviderService, adaptServiceCatalogItem } from "@shared/provider-services";
import { useDealerCommercialRate } from "@modules/dealer-finance/hooks/useDealerCommercialRate";
import type { PaginatedResponse } from "@shared/types/api";
import type {
  DealerOffersListParams,
  DealerOrdersListParams,
  Order,
  OrderDetail,
  Product,
  ServiceCatalogItem,
} from "../types";

export const dealerKeys = {
  all: ["dealer"] as const,
  products: {
    all: () => [...dealerKeys.all, "products"] as const,
    list: () => [...dealerKeys.products.all(), "list"] as const,
    detail: (id: string) => [...dealerKeys.products.all(), "detail", id] as const,
  },
  serviceCatalog: () => [...dealerKeys.all, "serviceCatalog"] as const,
  orders: {
    all: () => [...dealerKeys.all, "orders"] as const,
    list: (params?: DealerOrdersListParams) => [...dealerKeys.orders.all(), "list", params] as const,
    detail: (id: string) => [...dealerKeys.orders.all(), "detail", id] as const,
  },
  offers: {
    all: () => [...dealerKeys.all, "offers"] as const,
    list: (params?: DealerOffersListParams) => [...dealerKeys.offers.all(), "list", params] as const,
    detail: (id: string) => [...dealerKeys.offers.all(), "detail", id] as const,
  },
};

/**
 * The dealer's own provider-services rows, adapted to `Product`. Caller-scoped by the backend — no filter params.
 * Only fetched once the backend reports a commercial rate for the dealer: without one the dealer has no
 * products on Miqwad (backend rule), so none are loaded or shown anywhere in the dealer dashboard.
 */
export function useDealerProductsQuery() {
  const { status: rateStatus } = useDealerCommercialRate();
  return useQuery({
    queryKey: dealerKeys.products.list(),
    enabled: rateStatus === "set",
    queryFn: async (): Promise<PaginatedResponse<Product>> => {
      const page = await providerServicesApi.list();
      return { ...page, items: page.items.map(adaptProviderService) };
    },
    placeholderData: keepPreviousData,
  });
}

/** Single-fetch by id — used for the edit dialog and detail view. */
export function useDealerProductQuery(id: string) {
  return useQuery({
    queryKey: dealerKeys.products.detail(id),
    queryFn: async (): Promise<Product> => adaptProviderService(await providerServicesApi.get(Number(id))),
    enabled: !!id,
  });
}

/** The admin service catalog (`GET /api/Services`) for the dealer's service picker. */
export function useServiceCatalogQuery() {
  return useQuery({
    queryKey: dealerKeys.serviceCatalog(),
    queryFn: async (): Promise<ServiceCatalogItem[]> => {
      const page = await providerServicesApi.getCatalog();
      return page.items.map(adaptServiceCatalogItem);
    },
    // Shown from cache, then refreshed on every opening: the admin edits these names.
    staleTime: 0,
  });
}

/** LIVE orders list — provider-scoped by JWT; `orderType` filter is server-side. */
export function useDealerOrdersQuery(params: DealerOrdersListParams = {}) {
  return useQuery({
    queryKey: dealerKeys.orders.list(params),
    queryFn: async (): Promise<PaginatedResponse<Order>> => {
      const page = await dealerApi.getOrders(params);
      return { ...page, items: page.items.map(adaptRawOrder) };
    },
    placeholderData: keepPreviousData,
  });
}

/** LIVE order detail (GET /api/Orders/{id}). */
export function useDealerOrderQuery(id: string) {
  return useQuery({
    queryKey: dealerKeys.orders.detail(id),
    queryFn: async (): Promise<OrderDetail> => adaptRawOrderDetail(await dealerApi.getOrder(id)),
    enabled: !!id,
  });
}
