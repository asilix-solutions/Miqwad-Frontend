/**
 * @file TowTruckCorridorExplorer.tsx
 * @description Corridor Exploration Layer for InterCity Tow Truck Workspace (Phase 2C.2).
 * Enables operations staff to browse, search, and focus on configured highway transport corridors.
 *
 * Core Architecture & Compliance Rules:
 * 1. Uses verified Roads query layer (useAvailableRoadsQuery).
 * 2. Implemented as accessible filter/exploration chips with role="group" and aria-pressed.
 *    Strictly NOT application navigation tabs (zero role="tablist" / role="tab").
 * 3. Directional route distinction: A -> B and B -> A are independent directional corridors.
 * 4. Zero fabricated order counts: Server-side order totals per road do not exist in GET /api/Orders;
 *    no misleading page-local counts are derived or presented.
 * 5. Price separation invariant: Road.cost is strictly labelled as reference tariff, never implying
 *    that existing order amounts are overwritten or recalculated.
 * 6. Responsive mobile behavior: Horizontally scrollable corridor track without vertical crowding.
 */

import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Network,
  RefreshCw,
  Route,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAvailableRoadsQuery, useCitiesListQuery } from "@modules/admin/hooks/useRoadsQueries";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";
import { cn } from "@shared/lib/utils";

export interface TowTruckCorridorExplorerProps {
  selectedCorridorId: number | null;
  onSelectCorridor: (id: number | null) => void;
  onOpenNetworkView: () => void;
  className?: string;
}

export function TowTruckCorridorExplorer({
  selectedCorridorId,
  onSelectCorridor,
  onOpenNetworkView,
  className = "",
}: TowTruckCorridorExplorerProps) {
  const { t, i18n } = useTranslation();
  const isAr = isArabicLanguage(i18n.language);

  const [searchQuery, setSearchQuery] = useState("");

  const roadsQuery = useAvailableRoadsQuery();
  const citiesQuery = useCitiesListQuery();

  const cityMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const city of citiesQuery.data ?? []) {
      if (city.id && city.name) {
        map.set(city.id, city.name);
      }
    }
    return map;
  }, [citiesQuery.data]);

  const rawRoads = useMemo(() => roadsQuery.data ?? [], [roadsQuery.data]);

  // Enrich road items with resolved city names if snapshot was missing
  const corridors = useMemo(() => {
    return rawRoads.map((road) => ({
      ...road,
      resolvedOrigin:
        road.originCityName ?? cityMap.get(road.originCityId) ?? t("towTruck.unspecifiedCity"),
      resolvedDestination:
        road.destinationCityName ??
        cityMap.get(road.destinationCityId) ??
        t("towTruck.unspecifiedCity"),
    }));
  }, [rawRoads, cityMap, t]);

  // Client-side search filtering within the verified configured corridors list
  const filteredCorridors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return corridors;

    return corridors.filter((c) => {
      const origin = c.resolvedOrigin.toLowerCase();
      const dest = c.resolvedDestination.toLowerCase();
      return origin.includes(query) || dest.includes(query);
    });
  }, [corridors, searchQuery]);

  const selectedCorridor = useMemo(() => {
    if (selectedCorridorId === null) return null;
    return corridors.find((c) => c.id === selectedCorridorId) ?? null;
  }, [corridors, selectedCorridorId]);

  const currencySymbol = t("common.currency.sar") || (isAr ? "ر.س" : "SAR");

  return (
    <section
      aria-labelledby="tow-corridor-explorer-heading"
      className={cn(
        "border-ink-200/90 mb-4 rounded-2xl border bg-white p-3.5 shadow-2xs select-none sm:p-4",
        className,
      )}
    >
      {/* Corridor Explorer Header & Quick Actions */}
      <div className="border-ink-100 flex flex-col justify-between gap-2.5 border-b pb-3 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Route
              size={18}
              className="shrink-0 text-[var(--color-brand-orange)]"
              aria-hidden="true"
            />
            <h2
              id="tow-corridor-explorer-heading"
              className="text-sm font-bold text-[var(--color-brand-blue)] sm:text-base"
            >
              {t("towTruck.corridorsExplorerTitle")}
            </h2>
            <span className="text-ink-500 bg-ink-100 rounded-full px-2 py-0.5 text-[11px] font-semibold">
              {corridors.length}
            </span>
          </div>
          <p className="text-ink-500 mt-0.5 line-clamp-1 text-xs">
            {t("towTruck.corridorsExplorerSubtitle")}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-start sm:self-auto">
          {/* Geographic Corridor / Network View Entry Point (Phase 2C.2 Section 6) */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenNetworkView}
            className="h-8 gap-1.5 border-blue-200 bg-blue-50/60 text-xs font-semibold text-[var(--color-brand-blue)] hover:bg-blue-100/80"
            aria-label={t("towTruck.viewNetworkAriaLabel")}
          >
            <Network size={14} className="shrink-0 text-blue-600" aria-hidden="true" />
            <span>{t("towTruck.viewNetwork")}</span>
          </Button>

          {/* Quick Refresh */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void roadsQuery.refetch()}
            disabled={roadsQuery.isFetching}
            aria-busy={roadsQuery.isFetching || undefined}
            className="text-ink-500 hover:text-ink-900 h-8 w-8 p-0 disabled:opacity-100"
            aria-label={t("towTruck.refresh")}
          >
            <RefreshCw
              size={14}
              className={roadsQuery.isFetching ? "animate-spin" : ""}
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      {/* Corridors Filter / Search Bar (when more than 4 corridors exist) */}
      {corridors.length > 4 && (
        <div className="relative mt-2.5 max-w-xs">
          <Search
            size={13}
            className="text-ink-400 pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("towTruck.searchCorridorsPlaceholder")}
            aria-label={t("towTruck.searchCorridorsAriaLabel")}
            className="border-ink-200 bg-ink-50/50 text-ink-900 placeholder:text-ink-400 focus:ring-brand-blue h-8 w-full rounded-lg border ps-8 pe-7 text-xs transition-all focus:bg-white focus:ring-1 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-ink-400 hover:text-ink-700 absolute end-2 top-1/2 -translate-y-1/2 p-0.5"
              aria-label={t("towTruck.clearCorridorSearch")}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Corridor Chips Track */}
      <div className="mt-3">
        {roadsQuery.isPending ? (
          <div className="flex scrollbar-none items-center gap-2 overflow-x-auto py-1">
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="bg-ink-100 h-8 w-32 shrink-0 animate-pulse rounded-lg"
                aria-hidden="true"
              />
            ))}
          </div>
        ) : roadsQuery.isError ? (
          <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-800">
            <span>{t("towTruck.corridorsLoadError")}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void roadsQuery.refetch()}
              className="h-6 px-2 text-xs"
            >
              {t("towTruck.retry")}
            </Button>
          </div>
        ) : corridors.length === 0 ? (
          <div className="text-ink-500 bg-ink-50/60 border-ink-200 rounded-xl border border-dashed py-3 text-center text-xs">
            {t("towTruck.noAvailableCorridors")}
          </div>
        ) : (
          <div
            role="group"
            aria-label={t("towTruck.corridorsAriaLabel")}
            className="-mx-1 flex touch-pan-x scrollbar-none items-center gap-2 overflow-x-auto px-1 pt-0.5 pb-1.5"
          >
            {/* Default: All Corridors */}
            <button
              type="button"
              onClick={() => onSelectCorridor(null)}
              aria-pressed={selectedCorridorId === null}
              title={t("towTruck.corridorAllDesc")}
              className={cn(
                "group relative inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150",
                "focus-visible:ring-brand-blue focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none",
                selectedCorridorId === null
                  ? "bg-[var(--color-brand-blue)] text-white shadow-xs"
                  : "bg-ink-50/90 text-ink-700 hover:bg-ink-100/90 border-ink-200/70 border",
              )}
            >
              <Route size={13} className="shrink-0" aria-hidden="true" />
              <span>{t("towTruck.corridorAll")}</span>
            </button>

            {/* Configured Directional Corridors */}
            {filteredCorridors.map((road) => {
              const isSelected = selectedCorridorId === road.id;
              const formattedCost = road.cost.toLocaleString();

              return (
                <button
                  key={road.id}
                  type="button"
                  onClick={() => onSelectCorridor(isSelected ? null : road.id)}
                  aria-pressed={isSelected}
                  aria-label={t("towTruck.corridorChipAriaLabel", {
                    origin: road.resolvedOrigin,
                    destination: road.resolvedDestination,
                    cost: formattedCost,
                  })}
                  className={cn(
                    "group relative inline-flex min-h-[36px] shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs transition-all duration-150",
                    "focus-visible:ring-brand-blue focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:outline-none",
                    isSelected
                      ? "bg-[var(--color-brand-blue)] font-bold text-white shadow-xs"
                      : "bg-ink-50/90 text-ink-900 hover:bg-ink-100/90 border-ink-200/70 border font-medium",
                  )}
                >
                  <span className="flex items-center gap-1">
                    <span>{road.resolvedOrigin}</span>
                    <ArrowRight
                      size={11}
                      className={cn(
                        "shrink-0 transition-transform",
                        isAr ? "rotate-180" : "",
                        isSelected ? "text-blue-200" : "text-ink-400 group-hover:text-ink-700",
                      )}
                      aria-hidden="true"
                    />
                    <span>{road.resolvedDestination}</span>
                  </span>

                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-semibold select-none",
                      isSelected
                        ? "bg-white/20 text-white"
                        : "text-ink-500 border-ink-200/60 border bg-white",
                    )}
                  >
                    {formattedCost} {currencySymbol}
                  </span>
                </button>
              );
            })}

            {filteredCorridors.length === 0 && searchQuery && (
              <span className="text-ink-500 shrink-0 px-2 py-1 text-xs italic">
                {t("towTruck.noCorridorsFound")}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Selected Corridor Context Summary Card (Phase 2C.2 Section 5) */}
      {selectedCorridor && (
        <div
          className="mt-3.5 flex flex-col justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3 text-xs sm:flex-row sm:items-center sm:p-3.5"
          role="region"
          aria-label={t("towTruck.selectedCorridorTitle")}
        >
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-ink-900 inline-flex items-center gap-1.5 text-sm font-bold">
                <MapPin size={13} className="shrink-0 text-amber-600" aria-hidden="true" />
                <span>{selectedCorridor.resolvedOrigin}</span>
                <ArrowRight
                  size={12}
                  className={cn("text-ink-500 shrink-0", isAr ? "rotate-180" : "")}
                  aria-hidden="true"
                />
                <MapPin size={13} className="shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{selectedCorridor.resolvedDestination}</span>
              </span>

              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                <CheckCircle2 size={11} aria-hidden="true" />
                <span>{t("towTruck.routeStatusActive")}</span>
              </span>

              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-100/70 px-2 py-0.5 text-[10px] font-medium text-blue-900">
                <span>{t("towTruck.corridorInspectionBadge")}</span>
              </span>

              <span className="text-ink-500 border-ink-200/80 rounded border bg-white px-1.5 py-0.5 text-[10px]">
                {t("towTruck.corridorReferenceId")}: #{selectedCorridor.id}
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-ink-500 text-[11px] leading-relaxed">
                {t("towTruck.referenceTariffNote")}
              </p>
              <p className="text-[11px] leading-relaxed text-blue-900/80">
                {t("towTruck.corridorInspectionNotice")}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 self-start border-t border-blue-100 pt-2 sm:self-auto sm:border-t-0 sm:pt-0">
            <div className="text-end">
              <span className="text-ink-500 block text-[10px] font-medium">
                {t("towTruck.referenceTariff")}
              </span>
              <span className="text-sm font-bold text-[var(--color-brand-blue)]">
                {selectedCorridor.cost.toLocaleString()}{" "}
                <span className="text-ink-500 text-xs font-semibold">{currencySymbol}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                to="/admin/reference?tab=routes"
                className="border-ink-200 text-ink-700 hover:text-ink-900 hover:bg-ink-50 inline-flex h-8 items-center gap-1 rounded-lg border bg-white px-2.5 text-xs font-semibold transition-colors"
                title={t("towTruck.manageCorridorInReference")}
              >
                <ExternalLink size={12} aria-hidden="true" />
                <span className="hidden sm:inline">{t("towTruck.manageCorridorInReference")}</span>
              </Link>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onSelectCorridor(null)}
                className="text-ink-500 hover:text-ink-900 h-8 px-2 text-xs"
                aria-label={t("towTruck.clearCorridorSelection")}
              >
                <X size={14} className="me-1" aria-hidden="true" />
                <span>{t("towTruck.clearCorridorSelection")}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
