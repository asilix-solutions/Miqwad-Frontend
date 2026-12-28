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
import {
  providerServicesApi,
  adaptToCreatePayload,
  adaptToUpdatePayload,
  type UploadProgressHandler,
} from "@shared/provider-services";
import { AppError } from "@shared/types/api";
import { dealerKeys } from "./useDealerQueries";
import type { ProductFormValues } from "../schemas/productSchema";

export function useCreateProductMutation(onProgress?: UploadProgressHandler) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values: ProductFormValues) =>
      providerServicesApi.create(adaptToCreatePayload(values), onProgress),
    // Also after a failure: a timed-out save may have been applied, so the list must show the truth.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: dealerKeys.products.all() });
    },
  });
}

export function useUpdateProductMutation(onProgress?: UploadProgressHandler) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: Omit<ProductFormValues, "serviceId"> }) =>
      providerServicesApi.update(Number(id), adaptToUpdatePayload(values), onProgress),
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

/**
 * Deletes product images one at a time
 * (`DELETE /api/provider-services/{id}/attachments/{attachmentId}`) — PUT can
 * only append images. A 404 means the image is already gone, which is the
 * outcome the dealer asked for. Runs every id even if one fails (no retries)
 * and rejects if any failed, so the caller can tell the dealer. The product is
 * refetched either way so the UI shows what the server really kept.
 */
export function useDeleteProductImagesMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      productId,
      attachmentIds,
    }: {
      productId: string;
      attachmentIds: string[];
    }) => {
      const failedIds: string[] = [];
      for (const attachmentId of attachmentIds) {
        try {
          await providerServicesApi.removeImage(Number(productId), Number(attachmentId));
        } catch (error) {
          if (error instanceof AppError && error.status === 404) continue;
          failedIds.push(attachmentId);
        }
      }
      if (failedIds.length > 0) {
        throw new Error(`Failed to delete product images: ${failedIds.join(", ")}`);
      }
    },
    onSettled: (_, __, variables) => {
      void qc.invalidateQueries({ queryKey: dealerKeys.products.all() });
      void qc.invalidateQueries({ queryKey: dealerKeys.products.detail(variables.productId) });
    },
  });
}
