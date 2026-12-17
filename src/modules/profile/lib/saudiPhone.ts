/**
 * @file saudiPhone.ts
 *
 * Saudi mobile helpers for the account pages. The backend stores and expects
 * the `00966` + 9-digit form (e.g. `00966594168350`, same as signup and
 * login), while people type or paste every common variant: `594168350`,
 * `0594168350`, `+966 59 416 8350`, `966594168350`, Arabic-Indic digits.
 * Everything is reduced to the 9-digit local number first, then validated.
 */

const ARABIC_INDIC = "٠١٢٣٤٥٦٧٨٩";
const EXTENDED_ARABIC_INDIC = "۰۱۲۳۴۵۶۷۸۹";

/** Saudi mobile, local form: 5 followed by 8 digits. */
export const SAUDI_LOCAL_MOBILE = /^5\d{8}$/;

function toWesternDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (d) => {
    const i = ARABIC_INDIC.indexOf(d);
    return String(i >= 0 ? i : EXTENDED_ARABIC_INDIC.indexOf(d));
  });
}

/**
 * Reduces any typed/stored Saudi mobile form to its local digits
 * (`5XXXXXXXX` for a valid number). Never truncates: an over-long number
 * stays over-long so validation can reject it instead of silently cutting it.
 */
export function toLocalSaudiMobile(raw: string): string {
  let digits = toWesternDigits(raw).replace(/\D/g, "");
  if (digits.startsWith("00966")) digits = digits.slice(5);
  else if (digits.startsWith("966")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

/** Local `5XXXXXXXX` → backend `009665XXXXXXXX`. */
export function toBackendSaudiMobile(local: string): string {
  return `00966${toLocalSaudiMobile(local)}`;
}

/** Display form `+966 5XXXXXXXX` for any stored form; unknown shapes are shown as-is. */
export function formatSaudiMobile(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const local = toLocalSaudiMobile(raw);
  return SAUDI_LOCAL_MOBILE.test(local) ? `+966 ${local}` : raw;
}

/** Western digits only — for numeric fields such as the identity number. */
export function toDigitsOnly(raw: string): string {
  return toWesternDigits(raw).replace(/\D/g, "");
}
