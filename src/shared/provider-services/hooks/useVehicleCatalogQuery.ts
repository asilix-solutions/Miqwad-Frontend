/**
 * @file useVehicleCatalogQuery.ts
 * @description Brands + models for the provider-service fitment picker.
 * Silent query (toasts live in components); long staleTime — the catalog is
 * admin-managed and rarely changes.
 */
import { useQuery } from "@tanstack/react-query";
import { vehicleCatalogApi } from "../api/vehicleCatalogApi";

export const vehicleCatalogKeys = {
  all: ["vehicle-catalog", "public-brands"] as const,
};

export function useVehicleCatalogQuery(enabled = true) {
  return useQuery({
    queryKey: vehicleCatalogKeys.all,
    queryFn: vehicleCatalogApi.listBrandsWithModels,
    staleTime: 30 * 60_000,
    enabled,
  });
}
