/**
 * @file Pure input normalizers/formatters for the dealer signup wizard.
 * Kept free of React so they can be reused by the API layer and checked
 * offline (scripts/check-dealer-registration.cjs).
 */

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EXTENDED_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Converts Arabic-Indic / Persian digits to Western 0-9 (owner rule). */
export function toWesternDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_INDIC.indexOf(d);
    return String(i >= 0 ? i : EXTENDED_ARABIC_INDIC.indexOf(d));
  });
}

/** Keeps Western digits only, capped at `maxLength`. */
export function sanitizeDigits(value: string, maxLength: number): string {
  return toWesternDigits(value).replace(/\D/g, "").slice(0, maxLength);
}

/**
 * Normalizes what a user types or pastes into the local mobile field:
 * strips +966 / 00966 / 966 and a leading 0, keeps 9 digits.
 */
export function sanitizeLocalMobile(value: string): string {
  let digits = toWesternDigits(value).replace(/\D/g, "");
  if (digits.startsWith("00966")) digits = digits.slice(5);
  else if (digits.startsWith("966")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.slice(0, 9);
}

/** Saudi IBAN length: "SA" + 22 digits. */
export const SAUDI_IBAN_LENGTH = 24;

/**
 * Normalizes an IBAN the way the backend expects it: no spaces, uppercase.
 * Non-alphanumerics are dropped and Arabic digits converted, so pasted
 * values like "sa03 8000-0000 …" become "SA038000…".
 */
export function normalizeIban(value: string): string {
  return toWesternDigits(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, SAUDI_IBAN_LENGTH);
}

/** Groups a normalized IBAN in blocks of 4 for display: "SA03 8000 0000 …". */
export function formatIbanForDisplay(value: string): string {
  return normalizeIban(value).replace(/(.{4})(?=.)/g, "$1 ");
}

export interface NationalAddressParts {
  buildingNumber: string;
  street: string;
  district: string;
  city: string;
  postalCode: string;
  additionalNumber: string;
}

/**
 * Composes the national address exactly as the backend stores it:
 * "{building} {street}، {district}، {city} {postal} - إضافي: {additional}، المملكة العربية السعودية".
 * The stored value is Arabic regardless of UI language. Missing parts are
 * shown as "—" so the preview keeps its shape while the user types.
 */
export function composeNationalAddress(parts: NationalAddressParts): string {
  const p = (v: string) => v.trim() || "—";
  return `${p(parts.buildingNumber)} ${p(parts.street)}، ${p(parts.district)}، ${p(parts.city)} ${p(parts.postalCode)} - إضافي: ${p(parts.additionalNumber)}، المملكة العربية السعودية`;
}
