/**
 * @file saveError.ts
 * @description Turns a failed create/update of an offering into what the form
 * shows. The backend localises `message` and `errors[]` (Accept-Language), so
 * its own text is shown as is; everything else maps to an i18n key.
 */
import { AppError } from "@shared/types/api";

/** `code` of an HTTP 2xx whose envelope says `success: false` — a definite rejection. */
export const PROVIDER_SERVICE_REJECTED = "PROVIDER_SERVICE_REJECTED";

/** Axios's own English text, used by the HTTP layer when the body has no message. */
const TRANSPORT_MESSAGE =
  /^(Request failed with status code \d+|Network Error|timeout of \d+ms exceeded)$/;

export interface ProviderServiceSaveError {
  titleKey: string;
  /** Localised backend reasons. Empty → show `fallbackKey` instead. */
  messages: string[];
  fallbackKey: string;
}

const NOT_SAVED = "providerService.saveError.title";
const UNCONFIRMED = "providerService.saveError.unconfirmedTitle";

const FALLBACK_BY_STATUS: Record<number, string> = {
  400: "providerService.saveError.invalid",
  403: "providerService.saveError.forbidden",
  404: "providerService.saveError.notFound",
  409: "providerService.saveError.conflict",
};

export function resolveProviderServiceSaveError(error: unknown): ProviderServiceSaveError {
  const fallback = (titleKey: string, fallbackKey: string): ProviderServiceSaveError => ({
    titleKey,
    messages: [],
    fallbackKey,
  });

  if (!(error instanceof AppError)) {
    return fallback(UNCONFIRMED, "providerService.saveError.unconfirmed");
  }

  const isRejection = error.code === PROVIDER_SERVICE_REJECTED;
  // No status = no response (offline, timeout on a large upload): it may have been applied.
  if (error.status === undefined && !isRejection) {
    return fallback(UNCONFIRMED, "providerService.saveError.unconfirmed");
  }
  if (error.status !== undefined && error.status >= 500) {
    return fallback(UNCONFIRMED, "providerService.saveError.server");
  }

  // With `errors[]` present, `message` is only a generic "Invalid data." line.
  const candidates = error.errors?.length ? error.errors : [error.message];
  const messages = [...new Set(candidates.map((text) => text.trim()))].filter(
    (text) => text && !TRANSPORT_MESSAGE.test(text),
  );
  return {
    titleKey: NOT_SAVED,
    messages,
    fallbackKey: FALLBACK_BY_STATUS[error.status ?? 0] ?? "providerService.saveError.generic",
  };
}
