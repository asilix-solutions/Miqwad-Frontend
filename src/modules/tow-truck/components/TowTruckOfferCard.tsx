/**
 * @file TowTruckOfferCard.tsx
 * @description «تجهيز العرض» / «متابعة الطلب» — the single action owner of the
 * order workspace. Preparing an offer = the existing initial-assignment PUT
 * (driver + cost + duration for IntraCity, driver only for InterCity), behind a
 * fresh GET review and an explicit confirmation. All journals, guards and
 * reconcile rules come unchanged from `useInitialAssignment` / `useDriverOperations`.
 */
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { AlertCircle, Pencil, Route, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SaudiRiyalIcon } from "@shared/components/icons/SaudiRiyalIcon";
import { cn } from "@shared/lib/utils";
import { usePermissions } from "@shared/auth/usePermissions";
import { adminApi } from "@modules/admin/api/adminApi";
import { adminKeys } from "@modules/admin/hooks/useAdminQueries";
import type { AdminUserRow } from "@modules/admin/types";
import { orderDetailOptions } from "@modules/orders/hooks/useOrdersQueries";
import type { DriverOperations } from "../hooks/useDriverOperations";
import { useInitialAssignment } from "../hooks/useInitialAssignment";
import {
  assignmentRejection,
  DRIVER_REJECTIONS,
  driverEligibilityMessage,
} from "../lib/assignmentFeedback";
import {
  canSelectDriver,
  dispatchDraftSchema,
  dispatchSnapshot,
  normalizeArabicNumerals,
  quoteCostError,
  type DispatchDraft,
} from "../lib/dispatchModel";
import {
  canOfferRemoval,
  DEFAULT_DURATION,
  formatDurationRange,
  formatSar,
  journeyStage,
  parseDurationRange,
  type DurationRange,
  type JourneyStage,
} from "../lib/orderJourney";
import { adaptTowTruck, type TowTruckOrder } from "../lib/towTruckModel";
import { TowTruckPaymentFacts } from "./TowTruckPaymentFacts";
import { TowTruckDriverPickerDialog } from "./TowTruckDriverPickerDialog";
import { TowTruckDurationDialog } from "./TowTruckDurationDialog";
import {
  TowTruckDriverOperationFeedback,
  TowTruckRemoveDriverDialog,
} from "./TowTruckDriverRemoval";

interface Props {
  order: TowTruckOrder;
  stale: boolean;
  operations: DriverOperations;
  onAssignmentDirtyChange: (dirty: boolean) => void;
  onAssignmentBusyChange: (busy: boolean) => void;
  /**
   * Set only while the order has an open trip (not Accepted/Canceled) that the
   * admin may cancel; opens the «إلغاء الرحلة» dialog owned by the workspace.
   */
  onCancelTrip?: () => void;
  cancelTripDisabled?: boolean;
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-ink-500 block text-xs">{label}</span>
      {children}
      {hint}
    </div>
  );
}

function AmountBox({ value, muted }: { value: number | null; muted?: boolean }) {
  return (
    <div
      className={`flex h-16 items-center justify-between gap-3 rounded-[10px] px-4 ${muted ? "bg-ink-50" : "border-ink-200 border bg-white"}`}
    >
      <bdi className="text-brand-blue text-[28px] leading-none font-bold" dir="ltr">
        {formatSar(value)}
      </bdi>
      <SaudiRiyalIcon className="text-ink-500 size-5" title="SAR" />
    </div>
  );
}

const FOLLOW_UP_DRIVER_LINE: Partial<Record<JourneyStage, string>> = {
  awaitingPayment: "wsDriverLineAwaitingPayment",
  paymentFailed: "wsDriverLineAwaitingPayment",
  paymentUnverified: "wsDriverLineUnverified",
  refunded: "wsDriverLineUnverified",
  paid: "wsDriverLinePaid",
  inTransit: "wsDriverLineTransit",
  completed: "wsDriverLineCompleted",
  cancelled: "wsDriverLineCancelled",
};

export function TowTruckOfferCard({
  order,
  stale,
  operations,
  onAssignmentDirtyChange,
  onAssignmentBusyChange,
  onCancelTrip,
  cancelTripDisabled = false,
}: Props) {
  const { t, i18n } = useTranslation();
  const { can } = usePermissions();
  const qc = useQueryClient();
  const assignment = useInitialAssignment(order.id);
  const stage = journeyStage(order);
  const isIntra = order.dispatchService === "intracity";

  const [price, setPrice] = useState("");
  const [priceTouched, setPriceTouched] = useState(false);
  const [duration, setDuration] = useState<DurationRange>(
    () => parseDurationRange(order.duration) ?? DEFAULT_DURATION,
  );
  const [driver, setDriver] = useState<AdminUserRow | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [durationOpen, setDurationOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [review, setReview] = useState<{ values: DispatchDraft; snapshot: string } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = useRef<HTMLElement>(null);

  const busy = assignment.state.phase === "busy";
  const initialBlock = ["uncertain", "accepted"].includes(assignment.state.phase)
    ? (assignment.state.message ?? "r2UncertainFinality")
    : assignment.block(order);
  const canEdit = ["idle", "rejected", "retryable"].includes(assignment.state.phase);
  const canPrepare = can("orders.manage");
  const replacement = !!assignment.evidence;
  const removedDriverId =
    assignment.evidence && assignment.evidence !== "unverified"
      ? assignment.evidence.driverId
      : null;
  const busyDriverId =
    assignment.state.message && DRIVER_REJECTIONS.has(assignment.state.message)
      ? assignment.state.driverId
      : undefined;

  const dirty = price.trim() !== "" || driver !== null;
  useEffect(() => {
    onAssignmentDirtyChange(dirty && canEdit);
    return () => onAssignmentDirtyChange(false);
  }, [dirty, canEdit, onAssignmentDirtyChange]);
  useEffect(() => {
    onAssignmentBusyChange(busy);
    return () => onAssignmentBusyChange(false);
  }, [busy, onAssignmentBusyChange]);
  // A successful assignment moves the order to the follow-up view: drop the draft.
  const resetDraft = () => {
    setPrice("");
    setPriceTouched(false);
    setDriver(null);
  };

  const durationText = formatDurationRange(duration);
  const priceError = isIntra ? quoteCostError(price.trim()) : null;
  const driverReady = !!driver && canSelectDriver(driver) && driver.id !== busyDriverId;
  const draftReady = driverReady && !priceError;
  const actionable =
    stage === "prepare" && canPrepare && !initialBlock && !operations.initialBlocked && canEdit;
  const sendDisabled = !actionable || !draftReady || stale || busy || reviewing;
  const sending = reviewing || busy;

  const draftValues = (): DispatchDraft => ({
    driverId: driver?.id ?? "",
    cost: isIntra ? normalizeArabicNumerals(price.trim()) : "",
    duration: isIntra ? durationText : "",
  });

  // GET-only review: nothing is written to the Orders cache optimistically.
  const startReview = async () => {
    setPriceTouched(true);
    if (sendDisabled || !driver) return;
    const values = draftValues();
    if (!dispatchDraftSchema(isIntra).safeParse(values).success) return;
    setReviewing(true);
    setError(null);
    try {
      const [raw, freshDriver] = await Promise.all([
        qc.fetchQuery({ ...orderDetailOptions(order.id), staleTime: 0 }),
        qc.fetchQuery({
          queryKey: adminKeys.user(values.driverId),
          queryFn: () => adminApi.getUser(values.driverId),
          staleTime: 0,
        }),
      ]);
      const latest = adaptTowTruck(raw);
      if (
        latest.id !== order.id ||
        assignment.block(latest) ||
        dispatchSnapshot(latest) !== dispatchSnapshot(order)
      ) {
        setError("requestChanged");
      } else if (
        freshDriver.id !== values.driverId ||
        !canSelectDriver(freshDriver) ||
        freshDriver.id === latest.driverId
      ) {
        setError(driverEligibilityMessage(freshDriver, values.driverId) ?? "driverChanged");
      } else {
        setDriver(freshDriver);
        setReview({ values, snapshot: dispatchSnapshot(latest) });
      }
    } catch (failure) {
      setError(assignmentRejection(failure) ?? "reviewFailed");
    } finally {
      setReviewing(false);
    }
  };

  const reviewChanged =
    !!review &&
    (review.snapshot !== dispatchSnapshot(order) ||
      review.values.driverId !== driver?.id ||
      review.values.cost !== draftValues().cost ||
      review.values.duration !== draftValues().duration);

  const confirmSend = async () => {
    if (!review || !canEdit || initialBlock || stale || reviewChanged || !canPrepare) return;
    const result = await assignment.submit(review);
    setReview(null);
    if (result.phase === "success") resetDraft();
    card.current?.focus();
  };

  const checkOutcome = async () => {
    const result = await assignment.check();
    if (result.phase === "success") resetDraft();
  };

  const prepareHint = !driver
    ? isIntra
      ? "wsPrepareHintIntra"
      : "wsPrepareHintInter"
    : priceError && isIntra
      ? "wsPrepareHintPrice"
      : "wsPrepareHintReady";

  const removalAvailable = canOfferRemoval(order) && operations.authorized("remove");
  const removalDisabled =
    stale ||
    operations.locked ||
    operations.mutationConflict({ kind: "remove", orderId: order.id });

  const assignmentNotice = assignment.state.message && !review && (
    <div
      className="tow-ws-notice"
      data-phase={assignment.state.phase}
      role={assignment.state.phase === "rejected" ? "alert" : "status"}
      aria-atomic="true"
    >
      {assignment.state.phase === "rejected" && (
        <strong>{t("towTruck.assignmentRejectedTitle")}</strong>
      )}
      {assignment.state.reason && <p>{t(`towTruck.${assignment.state.reason}`)}</p>}
      <p>
        {t(
          `towTruck.${busyDriverId && driver && driver.id !== busyDriverId ? (assignment.state.message === "assignmentDriverBusy" ? "assignmentBusyPrevious" : "assignmentPreviousDriverRejected") : assignment.state.message}`,
        )}
      </p>
      {["uncertain", "accepted"].includes(assignment.state.phase) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            loading={busy}
            disabled={!canPrepare}
            onClick={() => void checkOutcome()}
          >
            {t("towTruck.checkOutcome")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!canPrepare || busy}
            onClick={() => assignment.dismiss()}
          >
            {t("towTruck.dismissLock")}
          </Button>
        </div>
      )}
    </div>
  );

  const prepareView = (
    <>
      {isIntra ? (
        <Field
          label={t("towTruck.wsPriceLabel")}
          hint={
            <p
              id="tow-offer-price-help"
              className={`text-[11px] ${priceTouched && priceError ? "text-danger-600" : "text-ink-500"}`}
            >
              {priceTouched && priceError ? t(`towTruck.${priceError}`) : t("towTruck.wsPriceHelp")}
            </p>
          }
        >
          <label className="focus-within:border-brand-blue focus-within:ring-brand-blue/15 has-[input[aria-invalid=true]]:border-danger-500 border-ink-200 flex h-16 items-center justify-between gap-3 rounded-[10px] border bg-white px-4 focus-within:ring-[3px]">
            <span className="sr-only">{t("towTruck.wsPriceLabel")}</span>
            <input
              value={price}
              onChange={(event) => {
                setPrice(event.target.value);
                setReview(null);
                setError(null);
              }}
              onBlur={() => setPriceTouched(true)}
              disabled={!actionable || busy}
              inputMode="decimal"
              dir="ltr"
              autoComplete="off"
              placeholder="0.00"
              aria-invalid={priceTouched && !!priceError}
              aria-describedby="tow-offer-price-help"
              className="text-brand-blue placeholder:text-ink-300 w-full min-w-0 bg-transparent text-[28px] font-bold outline-none disabled:cursor-not-allowed"
            />
            <SaudiRiyalIcon className="text-ink-500 size-5 shrink-0" title="SAR" />
          </label>
        </Field>
      ) : (
        <Field
          label={t("towTruck.wsFixedPriceLabel")}
          hint={
            <p className="text-ink-500 text-[11px]">
              {order.routeSummary
                ? t("towTruck.wsFixedPriceHelpRoute", { route: order.routeSummary })
                : t("towTruck.wsFixedPriceHelp")}
            </p>
          }
        >
          <AmountBox value={order.total} muted />
        </Field>
      )}

      {isIntra ? (
        <div className="flex items-end justify-between gap-3">
          <Field label={t("towTruck.wsDurationLabel")}>
            <p className="text-brand-blue text-base font-bold">{durationText}</p>
          </Field>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            disabled={!actionable || busy}
            onClick={() => setDurationOpen(true)}
          >
            <Pencil size={14} aria-hidden="true" />
            {t("towTruck.wsEditDuration")}
          </Button>
        </div>
      ) : (
        order.duration && (
          <Field label={t("towTruck.wsRouteDurationLabel")}>
            <p className="text-brand-blue text-base font-bold">{order.duration}</p>
          </Field>
        )
      )}

      <div className="space-y-3">
        <Field label={t("towTruck.wsDriverLabel")}>
          <p className="text-brand-blue text-lg font-bold">
            {driver ? driver.fullName || `#${driver.id}` : t("towTruck.wsNoDriver")}
          </p>
          <p className="text-ink-500 text-xs">
            {t(driver ? "towTruck.wsDriverSelectedLine" : "towTruck.wsNoDriverHint")}
          </p>
        </Field>
        <Button
          type="button"
          variant="outline"
          className="min-w-44"
          disabled={!actionable || busy}
          onClick={() => setPickerOpen(true)}
        >
          {t(driver ? "towTruck.wsChangeDriver" : "towTruck.wsChooseDriver")}
        </Button>
      </div>

      {initialBlock && !["uncertain", "accepted"].includes(assignment.state.phase) && (
        <p className="tow-ws-notice" data-phase="blocked" role="status">
          {t(`towTruck.${initialBlock}`)}
        </p>
      )}
      {operations.initialBlocked && (
        <p className="tow-ws-notice" data-phase="blocked" role="status">
          {t("towTruck.opsInitialHeld")}
        </p>
      )}
      {!canPrepare && <p className="text-ink-500 text-xs">{t("towTruck.preparePermission")}</p>}
      {replacement && actionable && (
        <p className="text-ink-500 text-xs">{t("towTruck.r2SameDriver")}</p>
      )}
      {error && (
        <p className="text-danger-600 flex items-start gap-1.5 text-xs" role="alert">
          <AlertCircle size={14} className="mt-px shrink-0" aria-hidden="true" />
          {t(`towTruck.${error}`)}
        </p>
      )}
      {stale && actionable && (
        <p className="text-ink-500 text-xs">{t("towTruck.reviewNeedsFresh")}</p>
      )}

      {actionable && <p className="text-ink-700 text-sm">{t(`towTruck.${prepareHint}`)}</p>}
      <div className="space-y-2">
        <Button
          type="button"
          size="lg"
          className={cn(
            "w-full sm:w-auto sm:min-w-56 sm:px-8",
            !sending &&
              "disabled:bg-ink-100 disabled:text-ink-500 disabled:opacity-100 disabled:shadow-none",
          )}
          loading={sending}
          disabled={sendDisabled}
          onClick={() => void startReview()}
        >
          {t("towTruck.wsSendOffer")}
        </Button>
        {sending && !review && (
          <p className="text-ink-500 text-xs" role="status" aria-live="polite">
            {t(
              `towTruck.${reviewing ? "reviewingDraft" : (assignment.state.message ?? "assignmentChecking")}`,
            )}
          </p>
        )}
      </div>
    </>
  );

  const followUpView = (
    <>
      <Field label={t(isIntra ? "towTruck.wsPriceLabel" : "towTruck.wsFixedPriceLabel")}>
        <AmountBox value={order.total} muted />
      </Field>
      <TowTruckPaymentFacts order={order} stage={stage} />
      {order.duration && (
        <Field label={t(isIntra ? "towTruck.wsDurationLabel" : "towTruck.wsRouteDurationLabel")}>
          <p className="text-brand-blue text-base font-bold">{order.duration}</p>
        </Field>
      )}
      <Field label={t("towTruck.wsDriverLabel")}>
        <p className="text-brand-blue text-lg font-bold">
          {order.assignment === "assigned"
            ? (order.driverName ?? t("towTruck.driverMissing"))
            : "—"}
        </p>
        {FOLLOW_UP_DRIVER_LINE[stage] && (
          <p className="text-ink-500 text-xs">{t(`towTruck.${FOLLOW_UP_DRIVER_LINE[stage]}`)}</p>
        )}
      </Field>
      <p className="text-ink-700 text-sm leading-relaxed">{t(`towTruck.wsStageText_${stage}`)}</p>
      <span className="tow-ws-stage-chip" data-stage={stage}>
        {t(`towTruck.wsStage_${stage}`)}
      </span>
      {/* Two different driver actions, each with its own effect spelled out
          (owner decision 2026-12-22: keep both, never merge them). */}
      {(removalAvailable || onCancelTrip) && (
        <div className="border-ink-200 space-y-3 border-t pt-4">
          <p className="text-ink-900 text-xs font-semibold">{t("towTruck.driverActionsTitle")}</p>
          {removalAvailable && (
            <div className="space-y-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-danger-600 hover:bg-danger-50 hover:text-danger-700 -ms-2 gap-1.5"
                disabled={removalDisabled}
                onClick={() => setRemoveOpen(true)}
                aria-describedby="tow-remove-driver-hint"
              >
                <UserMinus size={15} aria-hidden="true" />
                {t("towTruck.unassignDriver")}
              </Button>
              <p id="tow-remove-driver-hint" className="text-ink-500 text-xs leading-relaxed">
                {t("towTruck.removeDriverActionHint")}
              </p>
            </div>
          )}
          {onCancelTrip && (
            <div className="space-y-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-danger-600 hover:bg-danger-50 hover:text-danger-700 -ms-2 gap-1.5"
                disabled={cancelTripDisabled}
                onClick={onCancelTrip}
                aria-describedby="tow-cancel-trip-hint"
              >
                <Route size={15} aria-hidden="true" />
                {t("towTruck.tripCancelAction")}
              </Button>
              <p id="tow-cancel-trip-hint" className="text-ink-500 text-xs leading-relaxed">
                {t("towTruck.tripCancelActionHint")}
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );

  return (
    <section
      id="tow-offer-card"
      ref={card}
      tabIndex={-1}
      aria-labelledby="tow-offer-title"
      className={`tow-ws-card tow-ws-action space-y-6 ${actionable ? "is-actionable" : ""}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="tow-offer-title" className="text-brand-blue text-xl font-bold">
          {t(`towTruck.${stage === "prepare" ? "wsOfferTitle" : "wsFollowUpTitle"}`)}
        </h2>
        {actionable && <span className="tow-ws-action-chip">{t("towTruck.wsActionRequired")}</span>}
      </div>

      {assignmentNotice}
      <TowTruckDriverOperationFeedback operations={operations} />
      {stage === "prepare" ? prepareView : followUpView}

      <TowTruckDriverPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        selected={driver}
        excludedIds={[order.driverId, removedDriverId, busyDriverId].filter(
          (id): id is string => !!id,
        )}
        onConfirm={(next) => {
          setDriver(next);
          setReview(null);
          setError(null);
        }}
      />
      {isIntra && (
        <TowTruckDurationDialog
          open={durationOpen}
          value={duration}
          onOpenChange={setDurationOpen}
          onSave={(next) => {
            setDuration(next);
            setReview(null);
          }}
        />
      )}
      <TowTruckRemoveDriverDialog
        order={order}
        stale={stale}
        operations={operations}
        open={removeOpen}
        onOpenChange={setRemoveOpen}
      />

      <Dialog open={!!review} onOpenChange={(next) => !next && !busy && setReview(null)}>
        <DialogContent
          size="md"
          dir={i18n.dir()}
          className="gap-5 rounded-2xl border-0 bg-white sm:max-w-md"
        >
          <DialogHeader className="gap-2 pe-8 text-start sm:text-start">
            <DialogTitle className="text-brand-blue text-lg font-bold">
              {t(replacement ? "towTruck.r2ReplacementTitle" : "towTruck.wsConfirmTitle")}
            </DialogTitle>
            <DialogDescription className="text-ink-500 text-sm leading-relaxed">
              {t(isIntra ? "towTruck.wsConfirmHintIntra" : "towTruck.wsConfirmHintInter")}
            </DialogDescription>
          </DialogHeader>
          {review && (
            <dl className="border-ink-200 divide-ink-100 divide-y rounded-2xl border bg-[var(--color-surface-2)] px-4 text-sm">
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-ink-500">{t("towTruck.wsOrder")}</dt>
                <dd className="text-ink-900 font-semibold">
                  <bdi>{order.number}</bdi>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-ink-500">{t("towTruck.wsDriverLabel")}</dt>
                <dd className="text-ink-900 text-end font-semibold">
                  {driver?.fullName || `#${review.values.driverId}`}
                </dd>
              </div>
              {isIntra && (
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-ink-500">{t("towTruck.wsDurationLabel")}</dt>
                  <dd className="text-ink-900 text-end font-semibold">{review.values.duration}</dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4 py-3.5">
                <dt className="text-ink-500">
                  {t(isIntra ? "towTruck.wsPriceLabel" : "towTruck.wsFixedPriceLabel")}
                </dt>
                <dd className="text-brand-blue flex items-center gap-1.5 text-lg font-bold">
                  <bdi dir="ltr">
                    {formatSar(isIntra ? Number(review.values.cost) : order.total)}
                  </bdi>
                  <SaudiRiyalIcon className="size-4" title="SAR" />
                </dd>
              </div>
            </dl>
          )}
          {(reviewChanged || stale) && (
            <p
              className="border-danger-500/30 bg-danger-50 text-danger-700 rounded-xl border px-3 py-2 text-xs leading-relaxed"
              role="alert"
            >
              {t("towTruck.requestChanged")}
            </p>
          )}
          {busy && (
            <p className="text-ink-500 text-xs" role="status" aria-live="polite">
              {t(`towTruck.${assignment.state.message ?? "assignmentChecking"}`)}
            </p>
          )}
          <DialogFooter className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              className="w-full"
              loading={busy}
              disabled={stale || reviewChanged || !!initialBlock || !canEdit || !canPrepare}
              onClick={() => void confirmSend()}
            >
              {t("towTruck.wsConfirmSend")}
            </Button>
            <Button
              variant="outline"
              className="w-full"
              disabled={busy}
              onClick={() => setReview(null)}
            >
              {t("towTruck.editDraft")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
