/**
 * @file ProviderServiceFitmentFields.tsx
 *
 * Structured vehicle fitment for a provider-service offering: Brand(s) →
 * Model(s) → manufacture-year range. Writes the Swagger fields
 * `BrandIds[]`, `ModelIds[]`, `Years[]` that the mobile app reads and filters on.
 *
 * Interaction model (chosen for ~40 brands with logos and ~4–10 models each):
 *  - Selected brands are shown as cards; each card lists that brand's models
 *    as toggle chips. No chip selected = the part fits every model of the brand.
 *  - "Add brand" opens an inline searchable logo grid (inline, not a popover,
 *    so it scrolls correctly inside the modal dialog on desktop and mobile).
 *  - Years are a from/to range expanded to the `Years[]` list. "From" = any
 *    year clears the list; "to" only offers years after "from" (default: the
 *    same single year), so the range can't be invalid. A stored non-contiguous
 *    list is shown as its min–max range and saved as that range if edited.
 *
 * Everything is optional — empty means "not specified".
 */

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Car, Check, Plus, RotateCcw, Search, X } from "lucide-react";
import { cn } from "@shared/lib/utils";
import { ProviderSelect } from "@shared/provider-ui";
import { getBrandDisplayName, matchesBrandSearch } from "@modules/vehicles/lib/brandLocalization";
import { getModelDisplayName } from "@modules/vehicles/lib/modelLocalization";
import { useVehicleCatalogQuery } from "../hooks/useVehicleCatalogQuery";
import type {
  ProviderServiceBrandRef,
  ProviderServiceModelRef,
  VehicleCatalogBrand,
} from "../types";

export interface FitmentValue {
  brandIds: number[];
  modelIds: number[];
  years: number[];
}

interface Props {
  value: FitmentValue;
  onChange: (next: FitmentValue) => void;
  /** Names already stored on the offering — used if a brand/model left the public catalog. */
  knownBrands?: ProviderServiceBrandRef[];
  knownModels?: ProviderServiceModelRef[];
  disabled?: boolean;
}

const ANY_YEAR = "any";
const SAME_YEAR = "same";
const FIRST_YEAR = 1980;

function yearRange(from: number, to: number): number[] {
  const out: number[] = [];
  for (let y = from; y <= to; y++) out.push(y);
  return out;
}

export function ProviderServiceFitmentFields({
  value,
  onChange,
  knownBrands = [],
  knownModels = [],
  disabled,
}: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const catalogQuery = useVehicleCatalogQuery();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");

  const catalog = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);
  const catalogById = useMemo(() => new Map(catalog.map((b) => [b.id, b])), [catalog]);

  /** Brand cards to render — catalog entry if known, otherwise a stub from stored data. */
  const selectedBrands: VehicleCatalogBrand[] = value.brandIds.map((id) => {
    const fromCatalog = catalogById.get(id);
    if (fromCatalog) return fromCatalog;
    const stored = knownBrands.find((b) => b.id === id);
    return {
      id,
      name: stored?.name ?? `#${id}`,
      image: null,
      models: knownModels.filter((m) => m.brandId === id).map((m) => ({ id: m.id, name: m.name })),
    };
  });

  const selectedBrandSet = new Set(value.brandIds);
  const selectedModelSet = new Set(value.modelIds);

  const filteredCatalog = useMemo(
    () =>
      catalog.filter((b) => matchesBrandSearch(search, { id: b.id, name: b.name, image: b.image })),
    [catalog, search],
  );

  const toggleBrand = (brand: VehicleCatalogBrand) => {
    if (selectedBrandSet.has(brand.id)) {
      removeBrand(brand);
      return;
    }
    onChange({ ...value, brandIds: [...value.brandIds, brand.id] });
  };

  const removeBrand = (brand: VehicleCatalogBrand) => {
    const modelIdsOfBrand = new Set(brand.models.map((m) => m.id));
    for (const m of knownModels) if (m.brandId === brand.id) modelIdsOfBrand.add(m.id);
    onChange({
      ...value,
      brandIds: value.brandIds.filter((id) => id !== brand.id),
      modelIds: value.modelIds.filter((id) => !modelIdsOfBrand.has(id)),
    });
  };

  const toggleModel = (modelId: number) => {
    onChange({
      ...value,
      modelIds: selectedModelSet.has(modelId)
        ? value.modelIds.filter((id) => id !== modelId)
        : [...value.modelIds, modelId],
    });
  };

  // ── Years ────────────────────────────────────────────────────────────────
  const currentYear = new Date().getFullYear();
  const yearFrom = value.years.length ? Math.min(...value.years) : null;
  const yearTo = value.years.length ? Math.max(...value.years) : null;
  const lastYear = Math.max(currentYear + 1, yearTo ?? 0);
  const firstYear = Math.min(FIRST_YEAR, yearFrom ?? FIRST_YEAR);
  const allYears = yearRange(firstYear, lastYear).reverse();

  const handleFromChange = (v: string) => {
    if (v === ANY_YEAR) return onChange({ ...value, years: [] });
    const from = Number(v);
    const to = yearTo != null && yearTo >= from ? yearTo : from;
    onChange({ ...value, years: yearRange(from, to) });
  };

  const handleToChange = (v: string) => {
    if (yearFrom == null) return;
    const to = v === SAME_YEAR ? yearFrom : Number(v);
    onChange({ ...value, years: yearRange(yearFrom, Math.max(yearFrom, to)) });
  };

  const fromOptions = [
    { value: ANY_YEAR, label: t("providerService.fitment.anyYear") },
    ...allYears.map((y) => ({ value: String(y), label: String(y) })),
  ];
  const toOptions = [
    { value: SAME_YEAR, label: t("providerService.fitment.sameYear") },
    ...allYears.map((y) => ({
      value: String(y),
      label: String(y),
      disabled: yearFrom != null && y <= yearFrom,
    })),
  ];

  const brandLabel = (b: { id: number; name: string }) => getBrandDisplayName(b, lang);
  const modelLabel = (m: { id: number; name: string }, brandId: number) =>
    getModelDisplayName({ id: m.id, name: m.name, brandId }, lang, m.name);

  return (
    <div className="space-y-4">
      {/* ── Brands & models ─────────────────────────────────────────────── */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-[var(--color-ink-body)]">
            {t("providerService.fitment.brandsLabel")}
          </span>
          {value.brandIds.length > 0 && (
            <span className="text-xs text-[var(--color-muted)]">
              {t("providerService.fitment.brandsCount", { count: value.brandIds.length })}
            </span>
          )}
        </div>

        {selectedBrands.map((brand) => {
          const pickedCount = brand.models.filter((m) => selectedModelSet.has(m.id)).length;
          return (
            <div
              key={brand.id}
              className="rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] p-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <BrandLogo brand={brand} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--color-ink-body)]">
                      {brandLabel(brand)}
                    </p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {pickedCount === 0
                        ? t("providerService.fitment.allModels")
                        : t("providerService.fitment.modelsCount", { count: pickedCount })}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => removeBrand(brand)}
                  disabled={disabled}
                  aria-label={t("providerService.fitment.removeBrand", { name: brandLabel(brand) })}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-danger-50)] hover:text-[var(--color-danger-500)] disabled:opacity-50"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>

              {brand.models.length > 0 && (
                <div
                  role="group"
                  aria-label={t("providerService.fitment.modelsOf", { name: brandLabel(brand) })}
                  className="mt-3 flex flex-wrap gap-1.5"
                >
                  {brand.models.map((model) => {
                    const active = selectedModelSet.has(model.id);
                    return (
                      <button
                        key={model.id}
                        type="button"
                        aria-pressed={active}
                        disabled={disabled}
                        onClick={() => toggleModel(model.id)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50",
                          active
                            ? "border-[var(--color-brand-orange)] bg-[var(--color-brand-orange)]/10 text-[var(--color-brand-orange)]"
                            : "border-[var(--color-divider)] bg-[var(--color-surface-2)] text-[var(--color-ink-secondary)] hover:border-[var(--color-brand-orange)]/60",
                        )}
                      >
                        {active && <Check className="h-3 w-3" aria-hidden />}
                        <span dir="auto">{modelLabel(model, brand.id)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Inline brand picker */}
        {pickerOpen ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--color-brand-orange)]/40 bg-[var(--color-surface)] p-3">
            <div className="flex items-center gap-2">
              <div className="flex h-9 flex-1 items-center gap-2 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-surface)] px-3 focus-within:border-[var(--color-brand-orange)]">
                <Search className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden />
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("providerService.fitment.searchBrand")}
                  aria-label={t("providerService.fitment.searchBrand")}
                  className="h-full w-full bg-transparent text-sm outline-none placeholder:text-[var(--color-muted)]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  setSearch("");
                }}
                className="inline-flex h-9 shrink-0 items-center rounded-[var(--radius-md)] px-3 text-xs font-medium text-[var(--color-brand-orange)] hover:bg-[var(--color-brand-orange)]/10"
              >
                {t("providerService.fitment.done")}
              </button>
            </div>

            <div className="mt-3 max-h-60 overflow-y-auto">
              {catalogQuery.isLoading ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-[72px] animate-pulse rounded-[var(--radius-md)] bg-[var(--color-surface-2)]"
                    />
                  ))}
                </div>
              ) : catalogQuery.isError ? (
                <div className="flex flex-col items-center gap-2 py-6 text-center">
                  <p className="text-sm text-[var(--color-muted)]">
                    {t("providerService.fitment.loadError")}
                  </p>
                  <button
                    type="button"
                    onClick={() => catalogQuery.refetch()}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-brand-orange)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    {t("common.errorRetry")}
                  </button>
                </div>
              ) : filteredCatalog.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--color-muted)]">
                  {t("providerService.fitment.noBrandMatch")}
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {filteredCatalog.map((brand) => {
                    const active = selectedBrandSet.has(brand.id);
                    return (
                      <button
                        key={brand.id}
                        type="button"
                        aria-pressed={active}
                        disabled={disabled}
                        onClick={() => toggleBrand(brand)}
                        className={cn(
                          "relative flex flex-col items-center gap-1.5 rounded-[var(--radius-md)] border p-2 text-center transition-colors disabled:opacity-50",
                          active
                            ? "border-[var(--color-brand-orange)] bg-[var(--color-brand-orange)]/5"
                            : "border-[var(--color-divider)] hover:border-[var(--color-brand-orange)]/60 hover:bg-[var(--color-surface-2)]",
                        )}
                      >
                        {active && (
                          <span className="absolute end-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--color-brand-orange)] text-white">
                            <Check className="h-3 w-3" aria-hidden />
                          </span>
                        )}
                        <BrandLogo brand={brand} />
                        <span className="line-clamp-1 text-xs font-medium text-[var(--color-ink-body)]">
                          {brandLabel(brand)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setPickerOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border-2 border-dashed border-[var(--color-divider)] bg-[var(--color-surface)] px-4 py-3 text-sm font-medium text-[var(--color-ink-secondary)] transition-colors hover:border-[var(--color-brand-orange)] hover:text-[var(--color-brand-orange)] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden />
            {value.brandIds.length === 0
              ? t("providerService.fitment.addBrandFirst")
              : t("providerService.fitment.addBrand")}
          </button>
        )}
      </div>

      {/* ── Manufacture years ───────────────────────────────────────────── */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-3">
          <ProviderSelect
            id="fitment-year-from"
            label={t("providerService.fitment.yearFrom")}
            value={yearFrom != null ? String(yearFrom) : ANY_YEAR}
            onValueChange={handleFromChange}
            options={fromOptions}
            disabled={disabled}
          />
          <ProviderSelect
            id="fitment-year-to"
            label={t("providerService.fitment.yearTo")}
            value={
              yearTo != null && yearFrom != null && yearTo > yearFrom ? String(yearTo) : SAME_YEAR
            }
            onValueChange={handleToChange}
            options={toOptions}
            disabled={disabled || yearFrom == null}
          />
        </div>
        <p className="text-xs text-[var(--color-muted)]">
          {t("providerService.fitment.yearsHint")}
        </p>
      </div>
    </div>
  );
}

function BrandLogo({ brand }: { brand: { name: string; image: string | null } }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] border border-[var(--color-divider)] bg-white">
      {brand.image ? (
        <img src={brand.image} alt="" className="h-full w-full object-contain p-1" loading="lazy" />
      ) : (
        <Car className="h-4 w-4 text-[var(--color-muted)]" aria-hidden />
      )}
    </span>
  );
}
