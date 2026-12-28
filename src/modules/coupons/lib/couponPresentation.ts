import { asUtcTimestamp } from "@shared/lib/utcTimestamp";
import { AppError } from "@shared/types/api";
import type { Coupon } from "../types";

export function couponLifecycle(coupon: Coupon, now = Date.now()) {
  if (!coupon.isActive) return "disabled";
  const start = new Date(asUtcTimestamp(coupon.startDate)).getTime();
  const end = coupon.endDate === null ? null : new Date(asUtcTimestamp(coupon.endDate)).getTime();
  if (!Number.isFinite(start) || (end !== null && !Number.isFinite(end))) return "unknown";
  if (end !== null && end < now) return "expired";
  if (start > now) return "scheduled";
  return "active";
}
export function couponAmount(value: number, locale: string) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "SAR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 20,
  }).format(value);
}
export function couponPercentage(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 20 }).format(
    value / 100,
  );
}
export function couponErrorKey(error: unknown) {
  if (error instanceof AppError) {
    if (error.status === 404) return "coupons.errors.notFound";
    if (error.status === 403) return "coupons.errors.forbidden";
    if (error.status === 409) return "coupons.errors.conflict";
    if (error.status === 400 || error.code === "COUPON_REJECTED")
      return "coupons.errors.validation";
  }
  return "coupons.errors.request";
}
/** UTC wire value → the admin's local `YYYY-MM-DDTHH:mm` for a datetime-local input. */
export function couponDateInput(value: string | null) {
  if (!value) return "";
  const date = new Date(asUtcTimestamp(value));
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}
/** Local input → UTC instant. An untouched value goes back exactly as it came. */
export function couponWriteDate(value: string, original?: string | null) {
  if (original && couponDateInput(original) === value) return asUtcTimestamp(original);
  return couponUtcDate(value);
}
/** `datetime-local` value → UTC ISO, as the coupon endpoints expect. */
export function couponUtcDate(value: string) {
  return new Date(value).toISOString();
}
