/**
 * Pure rule behind `useDealerCommercialRate`: turns the profile and summary
 * reads into one status. `null` = not assigned ("missing"); any number,
 * including `0`, is assigned ("set").
 */
export type DealerCommercialRateStatus = "loading" | "error" | "missing" | "set";

interface RateRead {
  /** Query has data; `rate` is its value (`undefined` = field not sent). */
  hasData: boolean;
  rate: number | null | undefined;
  isError: boolean;
}

export interface ResolvedCommercialRate {
  status: DealerCommercialRateStatus;
  rate: number | null;
  /** Which read the answer comes from; drives retry. */
  source: "profile" | "summary";
}

/** Profile read only applies to the dealer's own account; `null` for admin. */
export function needsSummaryFallback(profile: RateRead | null): boolean {
  return profile === null || (profile.hasData && profile.rate === undefined);
}

export function resolveCommercialRate(
  profile: RateRead | null,
  summary: RateRead,
): ResolvedCommercialRate {
  if (profile !== null && !needsSummaryFallback(profile)) {
    if (!profile.hasData) {
      return { status: profile.isError ? "error" : "loading", rate: null, source: "profile" };
    }
    const rate = profile.rate ?? null;
    return { status: rate === null ? "missing" : "set", rate, source: "profile" };
  }
  if (summary.hasData) {
    const rate = summary.rate ?? null;
    return { status: rate === null ? "missing" : "set", rate, source: "summary" };
  }
  return { status: summary.isError ? "error" : "loading", rate: null, source: "summary" };
}
