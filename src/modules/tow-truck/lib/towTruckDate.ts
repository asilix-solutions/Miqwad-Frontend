/**
 * @file towTruckDate.ts
 * @description Centralized date and time formatting utilities for Tow Truck operations.
 * Strictly separates order creation timestamp (from backend) from queue refresh timestamp.
 * Provides localized absolute date/time and derived relative time.
 */
import { formatDate } from "@shared/lib/formatDate";
import { formatRelativeDate } from "@shared/lib/formatRelativeDate";
import { asUtcTimestamp } from "@shared/lib/utcTimestamp";

export interface TowTruckDateInfo {
  valid: boolean;
  absolute: string;
  relative: string | null;
  iso: string | null;
}

/**
 * Format order creation date reliably with localized absolute and relative outputs.
 * Invalid or missing timestamps return valid: false and fallback to '—'.
 */
export function formatTowTruckOrderDate(
  isoString: string | null | undefined,
  locale: string,
): TowTruckDateInfo {
  if (!isoString || typeof isoString !== "string" || !isoString.trim()) {
    return { valid: false, absolute: "—", relative: null, iso: null };
  }
  const trimmed = asUtcTimestamp(isoString.trim());
  const time = Date.parse(trimmed);
  if (!Number.isFinite(time)) {
    return { valid: false, absolute: "—", relative: null, iso: null };
  }
  const date = new Date(time);
  if (isNaN(date.getTime())) {
    return { valid: false, absolute: "—", relative: null, iso: null };
  }

  const absolute = formatDate(trimmed, locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const relative = formatRelativeDate(trimmed, locale);

  return {
    valid: true,
    absolute,
    relative,
    iso: date.toISOString(),
  };
}

/**
 * Formats client queue sync timestamp (dataUpdatedAt) as localized time (HH:mm).
 */
export function formatTowTruckSyncTime(
  timestamp: number | null | undefined,
  locale: string,
): string | null {
  if (!timestamp || !Number.isFinite(timestamp) || timestamp <= 0) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(timestamp);
  } catch {
    return null;
  }
}

/**
 * Payment window end (`paymentExpiresAt`, UTC like `createdAt`). Unpaid tow
 * orders are cancelled automatically once it passes (backend checks every 30 s).
 * Returns `null` for a missing or unreadable value.
 */
export function paymentDeadline(
  value: string | null | undefined,
  now: number,
): { expiresAt: number; expired: boolean; minutesLeft: number } | null {
  if (!value || !value.trim()) return null;
  const expiresAt = Date.parse(asUtcTimestamp(value.trim()));
  if (!Number.isFinite(expiresAt)) return null;
  const left = expiresAt - now;
  return { expiresAt, expired: left <= 0, minutesLeft: Math.max(0, Math.ceil(left / 60_000)) };
}
