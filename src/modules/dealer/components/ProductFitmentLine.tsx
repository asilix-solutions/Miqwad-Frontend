/**
 * @file ProductFitmentLine.tsx
 * @description One-line brand/model/year summary for a dealer product (card
 * and list rows), or an amber nudge when the product has no structured
 * fitment yet — products saved before the fields existed.
 */
import { Car } from "lucide-react";
import { hasFitment, summarizeFitment } from "@shared/provider-services";
import type { Product } from "../types";

/** Compact brand/model/year line — or a nudge when the product has none yet. */
export function ProductFitmentLine({
  product,
  lang,
  missingLabel,
}: {
  product: Product;
  lang: string;
  missingLabel: string;
}) {
  if (!hasFitment(product)) {
    return (
      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-warning-500)]">
        <Car className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {missingLabel}
      </p>
    );
  }
  const { vehicles, years } = summarizeFitment(product, lang);
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--color-muted)]">
      <Car className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="line-clamp-1" dir="auto">
        {[vehicles, years].filter(Boolean).join(" · ")}
      </span>
    </p>
  );
}
