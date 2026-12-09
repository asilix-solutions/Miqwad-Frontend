import { useMutation, useQueryClient } from "@tanstack/react-query";
import { providersApi } from "../api/providersApi";
import { providersKeys } from "./useProviderQueries";
import type { ProviderDocument, RegisterProviderRequest } from "../types";

/**
 * Write-side mutations for the providers module.
 * Each mutation invalidates the matching read query so the UI
 * re-renders with the freshest data automatically.
 */

export function useRegisterProviderMutation() {
  return useMutation({
    mutationFn: (payload: RegisterProviderRequest) => providersApi.register(payload),
  });
}

export function useUploadProviderDocumentsMutation(providerId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (documents: ProviderDocument[]) =>
      providersApi.uploadDocuments(providerId, documents),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: providersKeys.profile(providerId) });
    },
  });
}
