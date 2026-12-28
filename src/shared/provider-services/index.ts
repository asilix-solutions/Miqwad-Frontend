/**
 * @file index.ts
 * @description Barrel export for the shared provider-services flow —
 * `/api/provider-services` + `/api/Services` CRUD, adapters, form schema,
 * types, and the images picker. Consumed by dealer, scrap, and (eventually)
 * workshop provider modules.
 */
export * from "./types";
export * from "./api/providerServicesApi";
export * from "./lib/providerServiceAdapter";
export * from "./schemas/providerServiceSchema";
export { ProviderServiceImagesPicker } from "./components/ProviderServiceImagesPicker";
export {
  ProviderServiceFitmentFields,
  type FitmentValue,
} from "./components/ProviderServiceFitmentFields";
export { ProviderServiceSaveErrorBanner } from "./components/ProviderServiceSaveErrorBanner";
export { ServiceNamePicker } from "./components/ServiceNamePicker";
export { FitmentClearNotice } from "./components/FitmentClearNotice";
export { useUploadProgress } from "./hooks/useUploadProgress";
export * from "./lib/fitmentSummary";
export * from "./lib/fitmentClearing";
export * from "./lib/saveError";
