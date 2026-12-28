/**
 * @file dayBoundary.ts
 *
 * Turns a `<input type="date">` day into the UTC instant the list endpoints
 * expect in `FromDate` / `ToDate`. The backend stores timestamps in UTC and reads
 * a bare `ToDate` as the START of that day, which drops the whole last day.
 */

/** `day` is `yyyy-mm-dd` in the user's calendar; both edges are inclusive. */
export function dayBoundary(day: string, edge: "start" | "end"): string {
  const [year, month, date] = day.split("-").map(Number);
  return (
    edge === "start"
      ? new Date(year, month - 1, date)
      : new Date(year, month - 1, date, 23, 59, 59, 999)
  ).toISOString();
}
