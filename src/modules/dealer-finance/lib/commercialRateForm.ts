/**
 * Pure rules for the admin commission editor: parsing/validating the typed
 * percentage and the "example" price preview. No React, no transport.
 */
import { COMMERCIAL_RATE_MAX, COMMERCIAL_RATE_MIN } from "../api/commercialRatesApi";
import type { CommercialRate } from "../types";

export type RateInputError = "required" | "invalid" | "range" | "decimals";

/** Arabic-Indic / Persian digits and the Arabic decimal separator → ASCII. */
function normalizeDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .trim();
}

/** `null` when valid; otherwise the reason, in the order a user should fix it. */
export function rateInputError(raw: string): RateInputError | null {
  const value = normalizeDigits(raw);
  if (!value) return "required";
  if (!/^-?\d+(\.\d+)?$/.test(value)) return "invalid";
  const rate = Number(value);
  if (!Number.isFinite(rate)) return "invalid";
  if (rate < COMMERCIAL_RATE_MIN || rate > COMMERCIAL_RATE_MAX) return "range";
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return "decimals";
  return null;
}

/** The typed percentage as a number, or `null` while it is not valid. */
export function parseRateInput(raw: string): number | null {
  return rateInputError(raw) === null ? Number(normalizeDigits(raw)) : null;
}

/** Initial text of the input: "15.00" for 15, "" when nothing is configured. */
export function rateInputDefault(rate: CommercialRate | null): string {
  return rate ? rate.rate.toFixed(2) : "";
}

export const PREVIEW_DEALER_PRICE = 100;

export interface CommissionPreview {
  dealerPrice: number;
  rate: number;
  commission: number;
  customerPriceBeforeVat: number;
}

/** Miqwad adds its percentage ON TOP of the dealer's price; the dealer keeps the price. */
export function commissionPreview(
  rate: number,
  dealerPrice = PREVIEW_DEALER_PRICE,
): CommissionPreview {
  const commission = Math.round(dealerPrice * rate) / 100;
  return {
    dealerPrice,
    rate,
    commission,
    customerPriceBeforeVat: Math.round((dealerPrice + commission) * 100) / 100,
  };
}

/** An existing record whose rate or status would change needs a confirmation. */
export function needsChangeConfirmation(
  current: CommercialRate | null,
  next: { rate: number; isActive: boolean },
): boolean {
  return current !== null && (current.rate !== next.rate || current.isActive !== next.isActive);
}
