/**
 * @file useDealerMutations.ts
 *
 * Dealer React Query mutations.
 *
 * Orders are READ-ONLY (Phase B): the live `/api/Orders` backend exposes no
 * status-transition / ship / cancel endpoints, so there are no order
 * mutations here.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { providerServicesApi, adaptToCreatePayload, adaptToUpdatePayload } from "@shared/provider-services";
import { dealerKeys } from "./useDealerQueries";
import type { ProductFormValues } from "../schemas/productSchema";

export function useCreateProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: ProductFormValues) => providerServicesApi.create(adaptToCreatePayload(values)),
    // Also after a failure: a timed-out save may have been applied, so the list must show the truth.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: dealerKeys.products.all() });
    },
  });
}

export function useUpdateProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: Omit<ProductFormValues, "serviceId"> }) =>
      providerServicesApi.update(Number(id), adaptToUpdatePayload(values)),
    // Also after a failure: a timed-out save may have been applied, so the list must show the truth.
    onSettled: (_data, _error, variables) => {
      void qc.invalidateQueries({ queryKey: dealerKeys.products.all() });
      void qc.invalidateQueries({ queryKey: dealerKeys.products.detail(variables.id) });
    },
  });
}

export function useDeleteProductMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => providerServicesApi.remove(Number(id)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: dealerKeys.products.all() });
    },
  });
}
