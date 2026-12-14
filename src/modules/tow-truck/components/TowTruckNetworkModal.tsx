/**
 * @file TowTruckNetworkModal.tsx
 * @description On-demand InterCity Transport Network modal dialog (Phase 2C.2).
 * Displays a schematic network diagram of configured city corridors and reference tariffs.
 *
 * Compliance & Licensing Invariants (Phase 2C.2 Section 6):
 * 1. Visualized strictly as schematic connections between cities, NOT actual road geometry.
 * 2. Zero fabrication of highway polylines, GPS tracks, physical distances, ETAs, or live tracking.
 * 3. Transparently documents coordinate provenance: City coordinates originate from Google Places,
 *    and under Google Maps Platform ToS (clause 3.2.4(a)), displaying them on third-party Leaflet/OSM
 *    tile layers is a licensing violation. Full GIS mapping is deferred pending compliant licensing.
 */

import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, ExternalLink, Info, MapPin, Network, Route } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { RoadResponseDto } from "@modules/admin/api/roadsApi";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";
import { cn } from "@shared/lib/utils";

export interface TowTruckNetworkModalProps {
  open: boolean;
  onClose: () => void;
  roads: RoadResponseDto[];
  selectedCorridorId?: number | null;
  onSelectCorridor?: (id: number | null) => void;
}

export function TowTruckNetworkModal({
  open,
  onClose,
  roads,
  selectedCorridorId,
  onSelectCorridor,
}: TowTruckNetworkModalProps) {
  const { t, i18n } = useTranslation();
  const isAr = isArabicLanguage(i18n.language);

  const activeRoads = roads.filter((r) => r.isActive);
  const originCityIds = new Set(activeRoads.map((r) => r.originCityId));
  const destinationCityIds = new Set(activeRoads.map((r) => r.destinationCityId));

  const handleSelect = (roadId: number) => {
    onSelectCorridor?.(roadId);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        size="lg"
        className="max-h-[88vh] gap-0 overflow-y-auto rounded-2xl border-0 bg-white p-0 sm:max-w-2xl"
      >
        {/* Modal Header */}
        <DialogHeader className="border-ink-100 bg-ink-50/60 sticky top-0 z-10 border-b p-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-blue)] text-white shadow-2xs"
              aria-hidden="true"
            >
              <Network size={20} />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-[var(--color-brand-blue)] sm:text-lg">
                {t("towTruck.networkModalTitle")}
              </DialogTitle>
              <DialogDescription className="text-ink-500 mt-0.5 text-xs">
                {t("towTruck.networkModalDesc")}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 p-5">
          {/* Network Metrics Overview */}
          <div className="grid grid-cols-3 gap-2 text-center select-none">
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/70 p-3">
              <span className="block text-lg font-bold text-[var(--color-brand-blue)] sm:text-xl">
                {activeRoads.length}
              </span>
              <span className="text-[11px] font-medium text-blue-900">
                {t("towTruck.networkActiveCorridorsCount", { count: activeRoads.length })}
              </span>
            </div>
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3">
              <span className="block text-lg font-bold text-amber-900 sm:text-xl">
                {originCityIds.size}
              </span>
              <span className="text-[11px] font-medium text-amber-800">
                {t("towTruck.networkOriginCitiesCount", { count: originCityIds.size })}
              </span>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3">
              <span className="block text-lg font-bold text-emerald-900 sm:text-xl">
                {destinationCityIds.size}
              </span>
              <span className="text-[11px] font-medium text-emerald-800">
                {t("towTruck.networkDestinationCitiesCount", { count: destinationCityIds.size })}
              </span>
            </div>
          </div>

          {/* Schematic Connection Principle Notice */}
          <div
            className="flex items-start gap-2.5 rounded-xl border border-blue-200/70 bg-blue-50/50 p-3 text-xs text-blue-950"
            role="note"
          >
            <Info size={16} className="mt-0.5 shrink-0 text-blue-600" aria-hidden="true" />
            <div className="space-y-0.5">
              <span className="block text-[12px] font-semibold text-[var(--color-brand-blue)]">
                {t("towTruck.networkSchematicNoticeTitle")}
              </span>
              <p className="text-[11px] leading-relaxed text-blue-900">
                {t("towTruck.networkSchematicNotice")}
              </p>
            </div>
          </div>

          {/* Schematic Corridor Connections List */}
          <div className="space-y-2">
            <h3 className="text-ink-900 flex items-center gap-1.5 text-xs font-bold">
              <Route size={14} className="text-[var(--color-brand-orange)]" aria-hidden="true" />
              <span>{t("towTruck.corridorsExplorerTitle")}</span>
            </h3>

            {activeRoads.length === 0 ? (
              <div className="border-ink-200 text-ink-500 rounded-xl border border-dashed p-6 text-center text-xs">
                {t("towTruck.noAvailableCorridors")}
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {activeRoads.map((road) => {
                  const isSelected = selectedCorridorId === road.id;
                  const originName = road.originCityName ?? t("towTruck.unspecifiedCity");
                  const destinationName = road.destinationCityName ?? t("towTruck.unspecifiedCity");

                  return (
                    <div
                      key={road.id}
                      className={cn(
                        "flex flex-col justify-between gap-2.5 rounded-xl border p-3 transition-colors sm:flex-row sm:items-center",
                        isSelected
                          ? "border-[var(--color-brand-blue)] bg-blue-50/50 shadow-2xs"
                          : "border-ink-200 hover:border-ink-300 bg-white",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="text-ink-900 inline-flex items-center gap-1 text-xs font-bold">
                          <MapPin
                            size={12}
                            className="shrink-0 text-amber-600"
                            aria-hidden="true"
                          />
                          <span>{originName}</span>
                        </span>
                        <div
                          className="bg-ink-100 text-ink-500 flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          title={t("towTruck.corridorDirectionalNotice")}
                        >
                          <ArrowRight
                            size={11}
                            className={cn("text-ink-500 shrink-0", isAr && "rotate-180")}
                            aria-hidden="true"
                          />
                          <span>{isAr ? "مسار اتجاهي" : "Directional"}</span>
                        </div>
                        <span className="text-ink-900 inline-flex items-center gap-1 text-xs font-bold">
                          <MapPin
                            size={12}
                            className="shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>{destinationName}</span>
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 self-end sm:self-auto">
                        <div className="text-end">
                          <span className="text-ink-500 block text-[10px]">
                            {t("towTruck.referenceTariff")}
                          </span>
                          <span className="text-xs font-bold text-[var(--color-brand-blue)]">
                            {road.cost.toLocaleString()}{" "}
                            <span className="text-ink-500 text-[10px] font-medium">
                              {t("common.currency.sar") || (isAr ? "ر.س" : "SAR")}
                            </span>
                          </span>
                        </div>

                        <Button
                          variant={isSelected ? "default" : "outline"}
                          size="sm"
                          className={cn(
                            "h-7 px-2.5 text-xs",
                            isSelected &&
                              "bg-[var(--color-brand-blue)] text-white hover:bg-[var(--color-brand-blue)]/90",
                          )}
                          onClick={() => handleSelect(road.id)}
                        >
                          {isSelected ? (
                            <>
                              <CheckCircle2 size={12} aria-hidden="true" />
                              <span>{isAr ? "قيد المعاينة" : "Inspecting"}</span>
                            </>
                          ) : (
                            <span>{t("towTruck.networkSelectCorridorAction")}</span>
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <DialogFooter className="border-ink-100 bg-ink-50/40 flex flex-row items-center justify-between border-t p-4 sm:justify-between">
          <Link
            to="/admin/reference?tab=routes"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-brand-blue)] hover:underline"
            onClick={onClose}
          >
            <ExternalLink size={13} aria-hidden="true" />
            <span>{t("towTruck.manageCorridorInReference")}</span>
          </Link>
          <DialogClose asChild>
            <Button variant="outline" size="sm" onClick={onClose}>
              {t("towTruck.closeNetworkModal")}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
