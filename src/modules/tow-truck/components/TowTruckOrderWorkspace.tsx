/**
 * @file TowTruckOrderWorkspace.tsx
 * @description Order workspace «من العرض إلى اكتمال النقل» for IntraCity and
 * InterCity tow orders (one layout; the service only changes pricing, duration
 * and the parties shown). Action column: «تجهيز العرض / متابعة الطلب» + steps.
 * Details column: transport details (with map) and customer & vehicle.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Check, RefreshCw, Route, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";
import type { DriverOperations } from "../hooks/useDriverOperations";
import type { TowTruckCancellation } from "../hooks/useTowTruckCancellation";
import { useOrderTripQuery } from "../hooks/useTowTruckTrip";
import { tripCancellable, type TowTruckTrip } from "../api/tripsApi";
import { formatTowTruckSyncTime } from "../lib/towTruckDate";
import { journeyStage, journeyStep, type JourneyStage } from "../lib/orderJourney";
import type { TowTruckOrder } from "../lib/towTruckModel";
import { TowTruckCancelOrderDialog } from "./TowTruckCancelOrderDialog";
import { TowTruckCancelTripDialog } from "./TowTruckCancelTripDialog";
import { TowTruckOfferCard } from "./TowTruckOfferCard";
import { TowTruckCustomerCard, TowTruckTransportCard } from "./TowTruckOrderDetails";

interface Props {
  order: TowTruckOrder;
  operations: DriverOperations;
  cancellation: TowTruckCancellation;
  isFetching: boolean;
  stale: boolean;
  dataUpdatedAt?: number;
  onBack: () => void;
  onRefresh: () => void;
  cancelDialogOpen: boolean;
  setCancelDialogOpen: (open: boolean) => void;
  onAssignmentDirtyChange: (dirty: boolean) => void;
  onAssignmentBusyChange: (busy: boolean) => void;
}

const STEPS = ["wsStep1", "wsStep2", "wsStep3", "wsStep4"] as const;

function OrderSteps({ stage }: { stage: JourneyStage }) {
  const { t } = useTranslation();
  const current = journeyStep(stage);
  const finished = stage === "completed";
  return (
    <section className="tow-ws-card space-y-4" aria-labelledby="tow-steps-title">
      <h2 id="tow-steps-title" className="text-brand-blue text-lg font-bold">
        {t("towTruck.wsStepsTitle")}
      </h2>
      <ol className="space-y-2.5">
        {STEPS.map((key, index) => {
          const step = index + 1;
          const done = finished || step < current;
          const active = !finished && stage !== "cancelled" && step === current;
          return (
            <li
              key={key}
              className={`flex items-center gap-2.5 text-sm ${active ? "text-brand-blue font-bold" : done ? "text-ink-700" : "text-ink-400"}`}
              aria-current={active ? "step" : undefined}
            >
              <span
                className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  done
                    ? "bg-success-500 text-white"
                    : active
                      ? "bg-brand-orange text-white"
                      : "bg-ink-100 text-ink-500"
                }`}
                aria-hidden="true"
              >
                {done ? <Check size={13} /> : step}
              </span>
              {t(`towTruck.${key}`)}
              {done && <span className="sr-only">{t("towTruck.wsStepDone")}</span>}
            </li>
          );
        })}
      </ol>
      {stage === "cancelled" && (
        <p className="text-danger-600 text-xs">{t("towTruck.wsStepsCancelled")}</p>
      )}
    </section>
  );
}

export function TowTruckOrderWorkspace({
  order,
  operations,
  cancellation,
  isFetching,
  stale,
  dataUpdatedAt,
  onBack,
  onRefresh,
  cancelDialogOpen,
  setCancelDialogOpen,
  onAssignmentDirtyChange,
  onAssignmentBusyChange,
}: Props) {
  const { t, i18n } = useTranslation();
  const isAr = isArabicLanguage(i18n.language);
  const stage = journeyStage(order);
  const syncTime = formatTowTruckSyncTime(dataUpdatedAt ?? 0, i18n.language);
  const cancelled = stage === "cancelled";
  const paid = order.paymentCode === 2 || order.paymentStatus === "Paid";
  const terminal = cancelled || stage === "completed";
  // A trip exists once a driver is on the order; only then can it be cancelled.
  const tripQuery = useOrderTripQuery(order.id, !terminal && order.driverId !== null);
  const trip = tripQuery.data;
  // The dialog keeps the trip it was opened for: after a cancel the order loses
  // its driver and the trip query turns off, but the result must stay visible.
  const [dialogTrip, setDialogTrip] = useState<TowTruckTrip | null>(null);
  const subtitle = [
    t(`towTruck.wsService_${order.serviceType}`),
    order.isInterCity ? order.routeSummary : order.origin.title,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <header className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={onBack} className="text-ink-700 -ms-2 gap-1.5">
            {isAr ? (
              <ArrowRight size={15} aria-hidden="true" />
            ) : (
              <ArrowLeft size={15} aria-hidden="true" />
            )}
            {t("towTruck.backToQueue")}
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {syncTime && (
              <span className="text-ink-500 hidden text-[11px] sm:inline" role="status">
                {isFetching ? t("towTruck.refreshing") : t("towTruck.updated", { time: syncTime })}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              loading={isFetching}
              disabled={cancellation.busy}
              className="gap-1.5"
            >
              {!isFetching && <RefreshCw size={14} aria-hidden="true" />}
              {t("towTruck.refresh")}
            </Button>
            {!terminal && tripCancellable(trip) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setDialogTrip(trip)}
                disabled={cancellation.busy || isFetching}
                className="border-warning-500/50 text-ink-900 hover:bg-warning-50 gap-1.5"
              >
                <Route size={14} aria-hidden="true" />
                {t("towTruck.tripCancelAction")}
              </Button>
            )}
            {(!terminal || (cancelled && paid)) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCancelDialogOpen(true)}
                disabled={cancellation.busy || isFetching}
                className="border-danger-200 text-danger-600 hover:bg-danger-50 hover:text-danger-700 gap-1.5"
              >
                <XCircle size={14} aria-hidden="true" />
                {t(cancelled ? "towTruck.cancelRetryRefund" : "towTruck.cancelOrder")}
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <h1 className="text-brand-blue text-[28px] leading-tight font-bold">
              {t("towTruck.wsOrderTitle")} <bdi>{order.number}</bdi>
            </h1>
            {subtitle && <p className="text-ink-500 text-sm">{subtitle}</p>}
          </div>
          <span className="tow-ws-stage-pill" data-stage={stage}>
            {t(`towTruck.wsStage_${stage}`)}
          </span>
        </div>
        {stale && !isFetching && (
          <p className="tow-ws-notice" data-phase="blocked" role="status">
            {t("towTruck.p4rStaleWarning")}
          </p>
        )}
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,404px)_minmax(0,1fr)] lg:gap-12">
        <div className="space-y-4 lg:sticky lg:top-6">
          <TowTruckOfferCard
            order={order}
            stale={stale}
            operations={operations}
            onAssignmentDirtyChange={onAssignmentDirtyChange}
            onAssignmentBusyChange={onAssignmentBusyChange}
          />
          <OrderSteps stage={stage} />
        </div>
        <div className="space-y-4">
          <TowTruckTransportCard order={order} />
          <TowTruckCustomerCard order={order} />
        </div>
      </div>

      <TowTruckCancelOrderDialog
        order={order}
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        cancellation={cancellation}
      />
      {dialogTrip && (
        <TowTruckCancelTripDialog
          order={order}
          trip={dialogTrip}
          open
          onOpenChange={(open) => {
            if (!open) setDialogTrip(null);
          }}
        />
      )}
    </div>
  );
}
