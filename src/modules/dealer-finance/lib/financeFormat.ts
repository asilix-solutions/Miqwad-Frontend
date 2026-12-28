/**
 * Display helpers for dealer finance. Money is SAR, pre-VAT, always two
 * decimals; dates arrive in UTC and are shown in the viewer's local time.
 */
import { asUtcTimestamp } from "@shared/lib/utcTimestamp";

function numberLocale(language: string): string {
  return language.startsWith("ar") ? "ar-SA" : "en-US";
}

/** `1234.5` → `1,234.50` (locale digits, no currency sign — pair with the SAR icon). */
export function formatFinanceAmount(value: number, language: string): string {
  return new Intl.NumberFormat(numberLocale(language), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Plain-text money for sentences, toasts and aria labels (e.g. "120.00 SAR"). */
export function formatFinanceMoneyText(value: number, language: string, currency = "SAR"): string {
  try {
    return new Intl.NumberFormat(numberLocale(language), {
      style: "currency",
      currency,
      currencyDisplay: language.startsWith("ar") ? "symbol" : "code",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    // Not an ISO 4217 code: keep the amount and show the code as sent.
    return `${formatFinanceAmount(value, language)} ${currency}`;
  }
}

export function formatFinanceCount(value: number, language: string): string {
  return new Intl.NumberFormat(numberLocale(language)).format(value);
}

export function formatFinancePercent(value: number, language: string): string {
  // The API sends rates as percentages (10.00 = 10%).
  return new Intl.NumberFormat(numberLocale(language), {
    style: "percent",
    maximumFractionDigits: 2,
  }).format(value / 100);
}

/** UTC ISO → local calendar date. */
export function formatFinanceDate(iso: string | null, language: string): string {
  if (!iso) return "—";
  const date = new Date(asUtcTimestamp(iso));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(numberLocale(language), {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

/** UTC ISO → local date and time. */
export function formatFinanceDateTime(iso: string | null, language: string): string {
  if (!iso) return "—";
  const date = new Date(asUtcTimestamp(iso));
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(numberLocale(language), {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Calendar date of a UTC period boundary (statement months are UTC months). */
export function formatFinanceUtcDate(iso: string, language: string): string {
  const withZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  const date = new Date(withZone);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(numberLocale(language), {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}
