/**
 * @file TowTruckDriverPickerDialog.tsx
 * @description «تحديد السائق للطلب»: pick the driver who receives the offer.
 * Lists role-5 accounts (Users API, 10 per page). The backend exposes account
 * status only — not availability or connectivity — so the row shows that.
 * Selecting here only fills the local draft; nothing is sent until the admin
 * sends the offer and confirms it.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminUserRow } from "@modules/admin/types";
import { useTowTruckDrivers } from "../hooks/useTowTruckDrivers";
import { canSelectDriver } from "../lib/dispatchModel";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selected: AdminUserRow | null;
  /** Drivers that must not receive this order again (current or just-removed driver). */
  excludedIds: string[];
  onConfirm: (driver: AdminUserRow) => void;
}

export function TowTruckDriverPickerDialog({
  open,
  onOpenChange,
  selected,
  excludedIds,
  onConfirm,
}: Props) {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [choice, setChoice] = useState<AdminUserRow | null>(selected);
  const drivers = useTowTruckDrivers(page, open);
  const items = drivers.data?.items ?? [];
  const totalPages = Math.max(1, drivers.data?.totalPages ?? 1);

  const selectable = (driver: AdminUserRow) =>
    canSelectDriver(driver) && !excludedIds.includes(driver.id);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setChoice(selected);
        onOpenChange(next);
      }}
    >
      <DialogContent
        size="lg"
        dir={i18n.dir()}
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto sm:max-w-3xl"
      >
        <div className="flex items-start justify-between gap-4">
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle className="text-brand-blue text-xl font-bold">
              {t("towTruck.wsPickerTitle")}
            </DialogTitle>
            <DialogDescription className="text-ink-500 text-sm">
              {t("towTruck.wsPickerHint")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={drivers.isFetching}
              onClick={() => void drivers.refetch()}
              aria-label={t("towTruck.refresh")}
              title={t("towTruck.refresh")}
            >
              <RefreshCw
                size={15}
                className={drivers.isFetching ? "animate-spin" : ""}
                aria-hidden="true"
              />
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-w-24"
              onClick={() => onOpenChange(false)}
            >
              {t("towTruck.wsClose")}
            </Button>
          </div>
        </div>

        {drivers.isPending || (drivers.isFetching && !items.length) ? (
          <div className="space-y-3" role="status">
            <span className="sr-only">{t("towTruck.loadingDrivers")}</span>
            {[0, 1, 2].map((key) => (
              <div
                key={key}
                className="border-ink-200 h-[76px] animate-pulse rounded-xl border bg-white"
              />
            ))}
          </div>
        ) : drivers.isError ? (
          <div
            role="alert"
            className="border-danger-200 bg-danger-50 space-y-3 rounded-xl border p-4"
          >
            <p className="text-danger-700 text-sm">{t("towTruck.driverLoadError")}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void drivers.refetch()}
            >
              {t("towTruck.retry")}
            </Button>
          </div>
        ) : !items.length ? (
          <p className="border-ink-200 text-ink-500 rounded-xl border border-dashed p-6 text-center text-sm">
            {t("towTruck.noDrivers")}
          </p>
        ) : (
          <div role="radiogroup" aria-label={t("towTruck.wsPickerTitle")} className="space-y-3">
            {items.map((driver) => {
              const enabled = selectable(driver);
              const isChosen = choice?.id === driver.id;
              const current = excludedIds.includes(driver.id);
              return (
                <button
                  key={driver.id}
                  type="button"
                  role="radio"
                  aria-checked={isChosen}
                  disabled={!enabled}
                  onClick={() => setChoice(driver)}
                  className={`focus-visible:ring-brand-blue/25 flex w-full items-center justify-between gap-4 rounded-xl border bg-white p-4 text-start transition-colors outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-60 ${
                    isChosen
                      ? "border-brand-orange bg-brand-orange/[0.04] ring-brand-orange/30 ring-1"
                      : "border-ink-200 hover:border-ink-300 hover:bg-ink-50/60"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="text-brand-blue block truncate text-base font-bold">
                      {driver.fullName || t("towTruck.driverMissing")}
                    </span>
                    <span className="text-ink-500 mt-1 block truncate text-xs">
                      {driver.city}
                      {driver.city && driver.phoneNumber && " · "}
                      {driver.phoneNumber && <bdi>{driver.phoneNumber}</bdi>}
                      {!driver.city && !driver.phoneNumber && <bdi>#{driver.id}</bdi>}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-4 text-xs font-bold">
                    <span className={canSelectDriver(driver) ? "text-success-500" : "text-ink-400"}>
                      {t(
                        `towTruck.${current ? "wsDriverCurrent" : canSelectDriver(driver) ? "wsDriverActive" : "wsDriverInactive"}`,
                      )}
                    </span>
                    {enabled && (
                      <span className="text-brand-orange inline-flex min-w-12 items-center gap-1">
                        {isChosen && <Check size={14} aria-hidden="true" />}
                        {t(`towTruck.${isChosen ? "wsChosen" : "wsChoose"}`)}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            {!items.some(selectable) && (
              <p className="text-warning-500 text-xs" role="status">
                {t("towTruck.noActiveDrivers")}
              </p>
            )}
          </div>
        )}

        {totalPages > 1 && (
          <nav
            className="flex items-center justify-center gap-3"
            aria-label={t("towTruck.driverPages")}
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              {t("towTruck.previous")}
            </Button>
            <span className="text-ink-500 text-xs">
              {t("towTruck.pageOf", { page, total: totalPages })}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              {t("towTruck.next")}
            </Button>
          </nav>
        )}

        <DialogFooter className="items-center gap-3 sm:justify-between">
          <p className="text-brand-blue text-base font-bold" aria-live="polite">
            {choice
              ? t("towTruck.wsPickerSelected", { name: choice.fullName || `#${choice.id}` })
              : t("towTruck.wsPickerNone")}
          </p>
          <Button
            type="button"
            className="sm:min-w-52"
            disabled={!choice || !selectable(choice)}
            onClick={() => {
              if (!choice) return;
              onConfirm(choice);
              onOpenChange(false);
            }}
          >
            {t("towTruck.wsPickerConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
