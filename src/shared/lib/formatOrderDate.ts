/**
 * @file formatOrderDate.ts
 *
 * One shared, null-safe date formatter for live `/api/Orders` timestamps,
 * reused across provider modules (dealer orders, scrap salvage requests).
 *
 * The live `/api/Orders` `createdAt` is a UTC ISO string with NO timezone
 * suffix (e.g. `2026-08-30T11:20:00`), so it is marked as UTC before parsing.
 * Invalid / null / empty input renders as an em dash.
 */
import { asUtcTimestamp } from "./utcTimestamp";

/** Locale-aware absolute date+time, or "—" when the input is not parseable. */
export function formatOrderDate(
  value: string | null | undefined,
  lang: string,
): string {
  if (!value) return "—";
  const date = new Date(asUtcTimestamp(value));
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(lang === "ar" ? "ar-SA" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
