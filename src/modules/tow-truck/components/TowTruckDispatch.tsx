import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ClipboardList, Info, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@shared/auth/usePermissions";
import { adminApi } from "@modules/admin/api/adminApi";
import { adminKeys } from "@modules/admin/hooks/useAdminQueries";
import type { AdminUserRow } from "@modules/admin/types";
import { orderDetailOptions } from "@modules/orders/hooks/useOrdersQueries";
import { useInitialAssignment } from "../hooks/useInitialAssignment";
import { useTowTruckDrivers } from "../hooks/useTowTruckDrivers";
import { adaptTowTruck, type TowTruckOrder } from "../lib/towTruckModel";
import {
  canSelectDriver,
  dispatchDraftSchema,
  dispatchSnapshot,
  normalizeArabicNumerals,
  reviewMatchesDraft,
  type DispatchDraft,
} from "../lib/dispatchModel";

import { assignmentRejection, driverEligibilityMessage } from "../lib/assignmentFeedback";

export function TowTruckDispatch({
  order,
  onDirtyChange,
  onBusyChange,
  stale,
  operationsBlocked,
}: {
  order: TowTruckOrder;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  stale: boolean;
  operationsBlocked: boolean;
  removalHistory?: boolean;
}) {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const [review, setReview] = useState<{ values: DispatchDraft; snapshot: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reviewing = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);
  const feedbackRequested = useRef(false);
  const driverSection = useRef<HTMLFieldSetElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const assignment = useInitialAssignment(order.id);
  const busy = assignment.state.phase === "busy";
  const initialBlock = ["uncertain", "accepted"].includes(assignment.state.phase)
    ? (assignment.state.message ?? "r2UncertainFinality")
    : assignment.block(order);
  const replacement = !!assignment.evidence;
  const canEdit = ["idle", "rejected", "retryable"].includes(assignment.state.phase);
  const canPrepare = can("orders.manage");
  const drivers = useTowTruckDrivers(page, editing && canPrepare);
  const form = useForm<DispatchDraft>({
    resolver: zodResolver(dispatchDraftSchema(order.dispatchService === "intracity")),
    defaultValues: {
      driverId: "",
      cost: "",
      duration: order.duration ?? "",
    },
  });

  const draft = useWatch({ control: form.control });
  const { isDirty, isSubmitting, errors } = form.formState;
  useEffect(() => {
    onDirtyChange(isDirty && canEdit);
    return () => onDirtyChange(false);
  }, [isDirty, canEdit, onDirtyChange]);
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);
  useEffect(() => {
    if (review) reviewHeading.current?.focus();
  }, [review]);

  useEffect(() => {
    if (feedbackRequested.current && !busy && assignment.state.message && feedback.current) {
      feedbackRequested.current = false;
      feedback.current?.focus();
    }
  }, [assignment.state, busy, review]);

  const reviewDraft = async (values: DispatchDraft) => {
    const cost = normalizeArabicNumerals(values.cost);
    const draftValues = { ...values, cost };
    if (
      reviewing.current ||
      !canEdit ||
      initialBlock ||
      !canPrepare ||
      stale ||
      !selected ||
      !canSelectDriver(selected) ||
      (assignment.state.message === "assignmentDriverBusy" &&
        selected.id === assignment.state.driverId)
    )
      return;
    reviewing.current = true;
    setError(null);
    try {
      // GET-only review. Nothing is optimistically written to the Orders cache.
      const [raw, driver] = await Promise.all([
        qc.fetchQuery({ ...orderDetailOptions(order.id), staleTime: 0 }),
        qc.fetchQuery({
          queryKey: adminKeys.user(draftValues.driverId),
          queryFn: () => adminApi.getUser(draftValues.driverId),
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
        driver.id !== draftValues.driverId ||
        !canSelectDriver(driver) ||
        driver.id === latest.driverId
      ) {
        setError(driverEligibilityMessage(driver, draftValues.driverId) ?? "driverChanged");
      } else {
        setSelected(driver);
        setReview({ values: { ...draftValues }, snapshot: dispatchSnapshot(latest) });
      }
    } catch (error) {
      setError(assignmentRejection(error) ?? "reviewFailed");
    } finally {
      reviewing.current = false;
    }
  };
  const quoteChanged = !!review && !reviewMatchesDraft(review.values, draft);
  const reviewChanged = !!review && (review.snapshot !== dispatchSnapshot(order) || quoteChanged);
  const confirmAssignment = async () => {
    if (!review || !canEdit || initialBlock || stale || reviewChanged || !canPrepare) return;
    feedbackRequested.current = true;
    const result = await assignment.submit(review);
    if (result.phase === "success") {
      form.reset();
      setReview(null);
      setEditing(false);
    } else if (["retryable", "rejected"].includes(result.phase)) setReview(null);
  };
  const checkOutcome = async () => {
    feedbackRequested.current = true;
    const result = await assignment.check();
    if (result.phase === "success") {
      form.reset();
      setReview(null);
      setEditing(false);
    } else if (result.phase === "retryable") setReview(null);
  };
  if (operationsBlocked)
    return (
      <section className="tow-section">
        <h3 className="tow-section-title" id="tow-dispatch-title" tabIndex={-1}>
          {t("towTruck.dispatchTitle")}
        </h3>
        <p className="tow-hint">{t("towTruck.opsInitialHeld")}</p>
      </section>
    );
  return (
    <section className="tow-section tow-dispatch" aria-labelledby="tow-dispatch-title">
      <h3 id="tow-dispatch-title" tabIndex={-1} className="tow-section-title">
        <ClipboardList size={18} aria-hidden="true" />
        {t("towTruck.dispatchTitle")}
      </h3>
      <div className="tow-action-notice" id="tow-dispatch-blocked" role="status">
        <LockKeyhole size={18} aria-hidden="true" />
        <div>
          <strong>{t(replacement ? "towTruck.r2ReplacementTitle" : "towTruck.initialOnly")}</strong>
          <p>
            {t(`towTruck.${initialBlock ?? (replacement ? "r2ReplacementReady" : "initialReady")}`)}
          </p>
          {replacement && !initialBlock && <p>{t("towTruck.r2SameDriver")}</p>}
        </div>
      </div>
      {assignment.state.message && (!review || busy || !canEdit) && (
        <div
          ref={feedback}
          tabIndex={-1}
          className="tow-assignment-result"
          data-phase={assignment.state.phase}
          role={assignment.state.phase === "rejected" ? "alert" : "status"}
          aria-atomic="true"
        >
          {assignment.state.phase === "rejected" && (
            <strong>{t("towTruck.assignmentRejectedTitle")}</strong>
          )}
          {assignment.state.reason && <p>{t(`towTruck.${assignment.state.reason}`)}</p>}
          {assignment.state.operation && (
            <p className="tow-hint">
              {t("towTruck.opsContext", {
                order: assignment.state.operation.orderId,
                driver: assignment.state.operation.driverId,
              })}
            </p>
          )}
          <p>
            {t(
              `towTruck.${assignment.state.message === "assignmentDriverBusy" && selected && selected.id !== assignment.state.driverId ? "assignmentBusyPrevious" : assignment.state.message}`,
            )}
          </p>
          {["rejected", "uncertain", "accepted", "retryable"].includes(assignment.state.phase) &&
            editing &&
            isDirty && <p className="tow-hint">{t("towTruck.draftPreserved")}</p>}
          {assignment.state.message === "assignmentDriverBusy" &&
            editing &&
            !review &&
            !initialBlock && (
              <Button
                variant="outline"
                onClick={() => {
                  driverSection.current?.focus();
                  driverSection.current?.scrollIntoView({ block: "nearest" });
                }}
              >
                {t("towTruck.changeDriver")}
              </Button>
            )}
          {assignment.state.receipt &&
            assignment.state.receipt.cost !== undefined &&
            assignment.state.phase === "success" && (
              <p>
                {t("towTruck.sentQuote", {
                  cost: assignment.state.receipt.cost,
                  duration: assignment.state.receipt.duration,
                })}
              </p>
            )}
          {["uncertain", "accepted"].includes(assignment.state.phase) && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" disabled={!canPrepare} onClick={() => void checkOutcome()}>
                {t("towTruck.checkOutcome")}
              </Button>
              <Button
                variant="ghost"
                disabled={!canPrepare}
                onClick={() => assignment.dismiss()}
              >
                {t("towTruck.dismissLock")}
              </Button>
            </div>
          )}
        </div>
      )}
      {!canPrepare ? (
        <p className="tow-hint">{t("towTruck.preparePermission")}</p>
      ) : !canEdit && !busy ? null : !editing ? (
        <div className="tow-prepare-intro">
          <p className="tow-description">
            {t(order.isInterCity ? "towTruck.r2DriverOnlyHint" : "towTruck.prepareHint")}
          </p>
          <Button
            variant="outline"
            disabled={stale || !!initialBlock || busy}
            onClick={() => setEditing(true)}
          >
            {t(order.isInterCity ? "towTruck.r2PrepareDriver" : "towTruck.prepare")}
          </Button>
        </div>
      ) : review ? (
        <div className="tow-draft-review">
          <h4 ref={reviewHeading} tabIndex={-1}>
            {t(replacement ? "towTruck.r2ReplacementTitle" : "towTruck.confirmInitial")}
          </h4>
          <p className="tow-hint">
            {t(replacement ? "towTruck.r2ReplacementReady" : "towTruck.confirmInitialHint")}
          </p>
          {(reviewChanged || stale) && (
            <p className="tow-warning" role="alert">
              {t(quoteChanged ? "towTruck.quoteChanged" : "towTruck.requestChanged")}
            </p>
          )}
          <dl className="tow-draft-summary">
            <div>
              <dt>{t("towTruck.selected")}</dt>
              <dd>
                <bdi>{order.number}</bdi>
              </dd>
            </div>
            <div>
              <dt>{t("towTruck.proposedDriver")}</dt>
              <dd>
                {selected?.fullName || t("towTruck.driverMissing")}{" "}
                <bdi>#{review.values.driverId}</bdi>
              </dd>
            </div>
            {order.isInterCity ? (
              <div>
                <dt>{t("towTruck.r2RecordedTotal")}</dt>
                <dd>
                  <bdi>{order.total ?? "—"}</bdi>
                </dd>
              </div>
            ) : (
              <>
                <div>
                  <dt>{t("towTruck.proposedCost")}</dt>
                  <dd>
                    <bdi>{review.values.cost}</bdi>
                  </dd>
                </div>
                <div>
                  <dt>{t("towTruck.proposedDuration")}</dt>
                  <dd>{review.values.duration}</dd>
                </div>
              </>
            )}
          </dl>
          <Button variant="outline" disabled={busy} onClick={() => setReview(null)}>
            {t("towTruck.editDraft")}
          </Button>
          <Button
            className="tow-submit"
            disabled={busy || stale || reviewChanged || !!initialBlock || !canEdit || !canPrepare}
            onClick={() => void confirmAssignment()}
          >
            {t(
              busy
                ? `towTruck.${assignment.state.message ?? "assignmentChecking"}`
                : order.isInterCity
                  ? "towTruck.r2ConfirmDriver"
                  : "towTruck.assignDriver",
            )}
          </Button>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            void form.handleSubmit(reviewDraft)(event);
          }}
          className="tow-dispatch-form"
          noValidate
        >
          <p className="tow-hint">
            {t("towTruck.localOnly")} {t("towTruck.reviewRequired")}
          </p>
          <fieldset
            ref={driverSection}
            tabIndex={-1}
            disabled={isSubmitting || busy || !!initialBlock}
          >
            <legend>{t("towTruck.chooseDriver")}</legend>
            <Button
              type="button"
              variant="ghost"
              disabled={drivers.isFetching}
              onClick={() => void drivers.refetch()}
            >
              {t("towTruck.refresh")}
            </Button>
            <p className="tow-hint" id="tow-driver-help">
              {t("towTruck.driverChoiceHint")}
            </p>
            {selected && (
              <p className="tow-selected-driver">
                {t("towTruck.proposedDriver")}: {selected.fullName || t("towTruck.driverMissing")}{" "}
                <bdi>#{selected.id}</bdi>
              </p>
            )}
            {drivers.isFetching ? (
              <p role="status" className="tow-driver-loading">
                {t("towTruck.loadingDrivers")}
              </p>
            ) : drivers.isError ? (
              <div role="alert">
                <p>{t("towTruck.driverLoadError")}</p>
                <Button type="button" variant="outline" onClick={() => void drivers.refetch()}>
                  {t("towTruck.retry")}
                </Button>
              </div>
            ) : (
              drivers.data && (
                <>
                  <div className="tow-driver-options">
                    {drivers.data.items.map((driver) => (
                      <label key={driver.id} className="tow-driver-option">
                        <input
                          type="radio"
                          value={driver.id}
                          {...form.register("driverId")}
                          disabled={
                            !canSelectDriver(driver) ||
                            driver.id === order.driverId ||
                            (assignment.evidence &&
                              assignment.evidence !== "unverified" &&
                              driver.id === assignment.evidence.driverId) === true
                          }
                          aria-invalid={!!errors.driverId}
                          aria-describedby="tow-driver-help tow-driver-error"
                          onChange={(event) => {
                            void form.register("driverId").onChange(event);
                            setSelected(driver);
                            setReview(null);
                            setError(null);
                          }}
                        />
                        <span>
                          <strong>{driver.fullName || t("towTruck.driverMissing")}</strong>
                          <small>
                            <bdi>#{driver.id}</bdi> ·{" "}
                            {t(
                              `towTruck.${driver.id === order.driverId ? "currentDriver" : driver.isActive ? "activeAccount" : "inactiveAccount"}`,
                            )}
                          </small>
                        </span>
                      </label>
                    ))}
                  </div>
                  {!drivers.data.items.length ? (
                    <p className="tow-hint">{t("towTruck.noDrivers")}</p>
                  ) : !drivers.data.items.some(canSelectDriver) ? (
                    <p className="tow-hint text-warning-700" role="status">
                      {t("towTruck.noActiveDrivers")}
                    </p>
                  ) : null}
                  {page > Math.max(1, drivers.data.totalPages) ? (
                    <Button type="button" variant="outline" onClick={() => setPage(1)}>
                      {t("towTruck.firstPage")}
                    </Button>
                  ) : (
                    <nav className="tow-driver-pagination" aria-label={t("towTruck.driverPages")}>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={page <= 1}
                        onClick={() => setPage(page - 1)}
                      >
                        {t("towTruck.previous")}
                      </Button>
                      <span>
                        {t("towTruck.pageOf", {
                          page,
                          total: Math.max(drivers.data.totalPages, 1),
                        })}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        disabled={page >= drivers.data.totalPages}
                        onClick={() => setPage(page + 1)}
                      >
                        {t("towTruck.next")}
                      </Button>
                    </nav>
                  )}
                </>
              )
            )}
            <p id="tow-driver-error" className="tow-form-error" role="alert">
              {errors.driverId ? t("towTruck.driverRequired") : ""}
            </p>
            <div className="tow-quote-fields">
              {order.isInterCity ? (
                <div className="space-y-1">
                  <span className="text-ink-700 block text-xs font-semibold">
                    {t("towTruck.r2RecordedTotal")}
                  </span>
                  <div className="bg-brand-50/70 border-brand-blue/20 flex items-center justify-between rounded-md border p-2.5 text-xs">
                    <span className="text-brand-blue text-sm font-bold" dir="ltr">
                      {order.total
                        ? Number(order.total).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })
                        : "—"}{" "}
                      SAR
                    </span>
                    <span className="text-ink-600 border-ink-200 rounded border bg-white px-2 py-0.5 text-[11px] font-medium">
                      {t("towTruck.r2RecordedTotal")}
                    </span>
                  </div>
                  <small className="text-ink-500 block text-[11px] leading-tight">
                    {t("towTruck.r2RecordedTotalHint")}
                  </small>
                </div>
              ) : (
                <label>
                  {t("towTruck.proposedCost")}
                  <input
                    {...form.register("cost")}
                    inputMode="decimal"
                    dir="ltr"
                    autoComplete="off"
                    aria-invalid={!!errors.cost}
                    aria-describedby="tow-cost-error tow-cost-help"
                  />
                  <small id="tow-cost-help">{t("towTruck.costHelp")}</small>
                  <span id="tow-cost-error" className="tow-form-error">
                    {errors.cost?.message ? t(`towTruck.${errors.cost.message}`) : ""}
                  </span>
                </label>
              )}
              {!order.isInterCity && (
                <label>
                  {t("towTruck.proposedDuration")}
                  <input
                    {...form.register("duration")}
                    maxLength={100}
                    autoComplete="off"
                    aria-invalid={!!errors.duration}
                    aria-describedby="tow-duration-error"
                    placeholder={t("towTruck.durationExample")}
                  />
                  <span id="tow-duration-error" className="tow-form-error">
                    {errors.duration?.message ? t(`towTruck.${errors.duration.message}`) : ""}
                  </span>
                </label>
              )}
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="tow-form-error">
              {t(`towTruck.${error}`)}
            </p>
          )}
          {stale && <p className="tow-hint">{t("towTruck.reviewNeedsFresh")}</p>}
          <Button
            type="submit"
            disabled={
              isSubmitting ||
              busy ||
              !canEdit ||
              !!initialBlock ||
              stale ||
              (assignment.state.message === "assignmentDriverBusy" &&
                selected?.id === assignment.state.driverId)
            }
          >
            {t(
              `towTruck.${isSubmitting ? "reviewingDraft" : order.isInterCity ? "r2ReviewDriver" : "reviewDraft"}`,
            )}
          </Button>
        </form>
      )}
      {order.assignment === "assigned" && (
        <div
          className="border-ink-200 bg-ink-50/60 mt-4 space-y-3 rounded-xl border p-4"
          role="region"
          aria-label={t("towTruck.reassignDriver")}
        >
          <div className="flex items-start gap-2.5">
            <Info size={17} className="text-brand-blue mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <strong className="text-ink-900 block text-xs font-bold">
                {t("towTruck.reassignDriver")}
              </strong>
              <p className="text-ink-600 text-xs leading-relaxed">
                {t("towTruck.reassignWorkflowNotice")}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              const section = document.getElementById("tow-driver-operations-section");
              if (!section) return;
              const prefersReducedMotion = window.matchMedia(
                "(prefers-reduced-motion: reduce)",
              ).matches;
              section.scrollIntoView({
                behavior: prefersReducedMotion ? "instant" : "smooth",
                block: "nearest",
              });
              // Move focus to the section heading so keyboard users land in the right place.
              const heading = section.querySelector<HTMLElement>(
                "[id='tow-driver-operations-title']",
              );
              heading?.focus();
            }}
            className="border-ink-300 text-ink-800 min-h-[36px] gap-1.5 text-xs hover:bg-white"
          >
            <span>{t("towTruck.goToUnassign")}</span>
          </Button>
        </div>
      )}
    </section>
  );
}
