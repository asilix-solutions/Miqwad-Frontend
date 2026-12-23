/**
 * @file serviceSaveError.ts
 * @description What the catalogue service dialogs show after a failed write.
 * Reuses the offering resolver (backend reason first, i18n fallback second) and
 * replaces the two cases whose meaning differs for a catalogue service.
 */
import { AppError } from "@shared/types/api";
import {
  resolveProviderServiceSaveError,
  type ProviderServiceSaveError,
} from "@shared/provider-services/lib/saveError";
import { SERVICE_UPDATE_NOT_SENT } from "../api/serviceApi";

export function resolveServiceSaveError(error: unknown): ProviderServiceSaveError {
  if (error instanceof AppError && error.code === SERVICE_UPDATE_NOT_SENT) {
    return {
      titleKey: "providerService.saveError.title",
      messages: [],
      fallbackKey: "providerService.saveError.generic",
    };
  }
  const resolved = resolveProviderServiceSaveError(error);
  if (error instanceof AppError && error.status === 409) {
    return { ...resolved, fallbackKey: "superAdmin.taxonomy.servicesTab.form.nameTaken" };
  }
  return resolved;
}
