import type { GrantSubscriptionPayload } from "../types";

const DAY_MS = 86_400_000;

/** Plans a provider can be on now; leftover rows with a 0-day length are not. */
export function offeredPlans<T extends { isActive: boolean; durationInDays: number }>(
  plans: T[],
): T[] {
  return plans
    .filter((plan) => plan.isActive && plan.durationInDays >= 1)
    .sort((a, b) => a.durationInDays - b.durationInDays);
}

/** `Date` → the `YYYY-MM-DD` a date input shows, in local time. */
export function dateInputValue(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Start of the picked local day plus the plan's length, as UTC instants. */
export function subscriptionPeriod(
  day: string,
  durationInDays: number,
): Pick<GrantSubscriptionPayload, "startDate" | "endDate"> | null {
  const start = new Date(`${day}T00:00:00`);
  if (Number.isNaN(start.getTime()) || durationInDays < 1) return null;
  const end = new Date(start.getTime() + durationInDays * DAY_MS);
  if (Number.isNaN(end.getTime())) return null;
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}
