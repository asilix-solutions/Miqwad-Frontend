/**
 * @file utcTimestamp.ts
 *
 * Every date the backend returns is UTC, and most lose their `Z` on the way out
 * (backend docs v2.0.2, api-conventions.md §4). JavaScript reads such a string as
 * LOCAL time, which shows a new record as "3 hours ago" in Saudi Arabia.
 */
const BARE_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;

/** Marks a zoneless date-time as UTC; `Z`, offsets and date-only days are kept. */
export function asUtcTimestamp(value: string): string {
  return BARE_DATE_TIME.test(value) ? `${value}Z` : value;
}
