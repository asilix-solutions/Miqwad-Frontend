/**
 * @file fitmentSummary.ts
 * @description One-line, localized summary of an offering's structured
 * vehicle fitment (brands / models / years) for cards and detail views.
 */
import { getBrandDisplayName } from "@modules/vehicles/lib/brandLocalization";
import { getModelDisplayName } from "@modules/vehicles/lib/modelLocalization";
import type { ProviderService } from "../types";

export interface FitmentSummary {
  /** e.g. "Toyota (Camry, Corolla) · Hyundai" — empty when no brand is set. */
  vehicles: string;
  /** e.g. "2018–2022" or "2020" — null when no year is set. */
  years: string | null;
}

/** True when the offering has any structured fitment the mobile app can show. */
export function hasFitment(p: Pick<ProviderService, "brands" | "models" | "years">): boolean {
  return p.brands.length > 0 || p.models.length > 0 || p.years.length > 0;
}

export function formatYearsRange(years: number[]): string | null {
  if (years.length === 0) return null;
  const min = Math.min(...years);
  const max = Math.max(...years);
  return min === max ? String(min) : `${min}–${max}`;
}

export function summarizeFitment(
  p: Pick<ProviderService, "brands" | "models" | "years">,
  lang: string,
): FitmentSummary {
  const separator = lang.startsWith("ar") ? "، " : ", ";
  const brandIds = new Set(p.brands.map((b) => b.id));
  // A model whose brand wasn't returned still deserves a mention.
  const orphanModels = p.models.filter((m) => !brandIds.has(m.brandId));

  const parts = p.brands.map((brand) => {
    const name = getBrandDisplayName(brand, lang);
    const models = p.models
      .filter((m) => m.brandId === brand.id)
      .map((m) => getModelDisplayName(m, lang, m.name));
    return models.length ? `${name} (${models.join(separator)})` : name;
  });
  for (const m of orphanModels) parts.push(getModelDisplayName(m, lang, m.name));

  return { vehicles: parts.join(" · "), years: formatYearsRange(p.years) };
}
