/**
 * Silent queries for the admin Warehouse page. Keys are scoped by the signed-in
 * user so a different admin on the same tab never sees cached figures.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { retryTransient } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { warehouseApi } from "../api/warehouseApi";
import type {
  WarehouseDealersParams,
  WarehouseStockParams,
  WarehouseSummaryParams,
} from "../types";

export const warehouseKeys = {
  all: (userId: string | number | undefined) => ["warehouse", userId ?? "anonymous"] as const,
};

function useWarehouseKey() {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return warehouseKeys.all(userId);
}

export function useWarehouseSummaryQuery(params: WarehouseSummaryParams) {
  const key = useWarehouseKey();
  return useQuery({
    queryKey: [...key, "summary", params],
    queryFn: ({ signal }) => warehouseApi.summary(params, signal),
    placeholderData: keepPreviousData,
    retry: retryTransient,
  });
}

export function useWarehouseStockQuery(params: WarehouseStockParams, enabled = true) {
  const key = useWarehouseKey();
  return useQuery({
    queryKey: [...key, "stock", params],
    queryFn: ({ signal }) => warehouseApi.stock(params, signal),
    placeholderData: keepPreviousData,
    retry: retryTransient,
    enabled,
  });
}

export function useWarehouseDealersQuery(params: WarehouseDealersParams, enabled = true) {
  const key = useWarehouseKey();
  return useQuery({
    queryKey: [...key, "dealers", params],
    queryFn: ({ signal }) => warehouseApi.dealers(params, signal),
    placeholderData: keepPreviousData,
    retry: retryTransient,
    enabled,
  });
}
