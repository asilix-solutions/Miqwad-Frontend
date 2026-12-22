/**
 * @file fitmentClearing.ts
 * @description Detects fitment lists the user emptied on an existing offering.
 *
 * Backend contract (docs, provider-services §2): on PUT, leaving out
 * `brandIds`, `modelIds` or `years` KEEPS the stored list, and multipart has no
 * documented way to send an empty list. Saving such an edit would report
 * success while the old values stay, so the form stops it first.
 *
 * TODO(backend): drop this guard once the PUT documents how to clear a list.
 */
import type { ProviderService } from "../types";

export type FitmentList = "brands" | "models" | "years";

interface FitmentIds {
  brandIds: number[];
  modelIds: number[];
  years: number[];
}

type StoredFitment = Pick<ProviderService, "brands" | "models" | "years">;

/** Form values of a stored offering. A model implies its brand even if only the model came back. */
export function toFitmentIds(stored: StoredFitment): FitmentIds {
  return {
    brandIds: [
      ...new Set([...stored.brands.map((b) => b.id), ...stored.models.map((m) => m.brandId)]),
    ],
    modelIds: stored.models.map((m) => m.id),
    years: stored.years,
  };
}

/** Lists that were stored and are now empty, so the backend would silently keep them. */
export function findUnsavableClears(
  stored: StoredFitment | undefined,
  next: FitmentIds,
): FitmentList[] {
  if (!stored) return [];
  const before = toFitmentIds(stored);
  const cleared: FitmentList[] = [];
  if (before.brandIds.length > 0 && next.brandIds.length === 0) cleared.push("brands");
  // Removing every brand removes its models too; one line about brands is enough.
  else if (before.modelIds.length > 0 && next.modelIds.length === 0) cleared.push("models");
  if (before.years.length > 0 && next.years.length === 0) cleared.push("years");
  return cleared;
}

/** Puts back only the cleared lists. Brands and models return together: a model needs its brand. */
export function restoreCleared(
  stored: StoredFitment,
  next: FitmentIds,
  cleared: FitmentList[],
): FitmentIds {
  const before = toFitmentIds(stored);
  const vehicles = cleared.includes("brands") || cleared.includes("models") ? before : next;
  return {
    brandIds: vehicles.brandIds,
    modelIds: vehicles.modelIds,
    years: cleared.includes("years") ? before.years : next.years,
  };
}
