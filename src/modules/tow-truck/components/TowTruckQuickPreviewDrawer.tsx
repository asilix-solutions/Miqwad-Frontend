/**
 * Quick preview of a tow order from the queue: stage, next action and the key
 * facts, in the same visual language as the order workspace. Read-only; the
 * only way forward is opening the order. The exported name preserves queue integration.
 */
import { useCallback, useRef, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { Dialog as DialogPrimitive } from "radix-ui";
import { X, RefreshCw } from "lucide-react";
import {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { handleOrderLinkClick, safeQueueUrl } from "../lib/queueContinuity";
import type { TowTruckOrder } from "../lib/towTruckModel";
import { previewRestrictions } from "../lib/previewPresentation";
import { formatSar } from "../lib/orderJourney";
import { queueRoute, queueRowModel } from "../lib/queuePresentation";
import { driverOperationBlocks, initialOperationBlocks } from "../lib/driverOperationGuards";
import { cancellationBlocks } from "../lib/cancellationJournal";
import { SaudiRiyalIcon } from "@shared/components/icons/SaudiRiyalIcon";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";
import { TowTruckServiceIcon } from "./TowTruckServiceIcon";

/** Local operation locks: the order must be reviewed in the workspace first. */
const LOCK_KEYS = new Set(["p3rDriverLock", "p3rAssignmentLock", "p3rCancellationLock"]);

interface Props {
  open: boolean;
  order: TowTruckOrder | null | undefined;
  isLoading?: boolean;
  isError?: boolean;
  onClose: () => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  fromQueue: string;
  returnScrollY?: number;
  onRestoreFocus: () => void;
}

export function TowTruckQuickPreviewDrawer({
  open,
  order,
  isLoading = false,
  isError = false,
  onClose,
  onRefresh,
  isRefreshing = false,
  fromQueue,
  returnScrollY,
  onRestoreFocus,
}: Props) {
  const { t, i18n } = useTranslation();
  const isAr = isArabicLanguage(i18n.language);
  const navigate = useNavigate();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const actor = useAppSelector((state) => state.auth.user?.id) ?? "";
  const qc = useQueryClient();
  const subscribe = useCallback(
    (notify: () => void) => {
      const unsubscribe = qc.getQueryCache().subscribe(notify);
      window.addEventListener("storage", notify);
      window.addEventListener("focus", notify);
      return () => {
        unsubscribe();
        window.removeEventListener("storage", notify);
        window.removeEventListener("focus", notify);
      };
    },
    [qc],
  );
  const snapshot = useCallback(() => {
    if (!open || !order) return "[]";
    const restrictions = previewRestrictions(order);
    // Read existing actor-scoped locks only; never initialize mutation hooks or clear journals.
    if (driverOperationBlocks(qc, actor, order.id)) restrictions.unshift("p3rDriverLock");
    if (initialOperationBlocks(qc, actor, order.id)) restrictions.unshift("p3rAssignmentLock");
    if (cancellationBlocks(qc, actor, order.id)) restrictions.unshift("p3rCancellationLock");
    return JSON.stringify(restrictions);
  }, [actor, open, order, qc]);
  const warnings: string[] = JSON.parse(useSyncExternalStore(subscribe, snapshot, () => "[]"));
  const showOrder = !!order && !isLoading;
  const row = order
    ? queueRowModel(
        order,
        warnings.some((key) => LOCK_KEYS.has(key)),
      )
    : null;
  // Before an offer exists the order has no payment yet; that is not a warning.
  const shownWarnings =
    row?.stage === "prepare" ? warnings.filter((key) => key !== "p3rPaymentUnknown") : warnings;
  const route = order ? queueRoute(order) : null;
  const vehicle = order ? ((isAr ? order.vehicleAr : order.vehicle) ?? order.vehicle) : null;
  const hasAmount = !!order && order.total !== null && order.total > 0;
  return (
    <Dialog modal open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogPortal>
        <DialogOverlay className="tow-preview-overlay" />
        <DialogPrimitive.Content
          data-tow-preview="true"
          className="tow-qp"
          dir={i18n.dir()}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            titleRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onRestoreFocus();
          }}
        >
          <header className="tow-qp-header">
            <div className="min-w-0 space-y-2">
              <DialogDescription className="text-ink-500 text-xs">
                {t("towTruck.wsQpEyebrow")}
              </DialogDescription>
              <DialogTitle
                ref={titleRef}
                tabIndex={-1}
                className="text-brand-blue text-xl font-bold outline-none"
              >
                {t("towTruck.wsOrderTitle")} {showOrder && <bdi>{order.number}</bdi>}
              </DialogTitle>
              {showOrder && row && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tow-ws-stage-pill tow-ql-stage" data-stage={row.stage}>
                    {t(`towTruck.wsStage_${row.stage}`)}
                  </span>
                  <span className="tow-qp-service" data-service={order.dispatchService}>
                    <TowTruckServiceIcon service={order.dispatchService} className="h-4 w-3" />
                    {t(`towTruck.wsService_${order.dispatchService}`)}
                  </span>
                </div>
              )}
            </div>
            <DialogClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-10 shrink-0"
                aria-label={t("towTruck.closePreview")}
              >
                <X aria-hidden="true" size={18} />
              </Button>
            </DialogClose>
          </header>
          <div className="tow-qp-body">
            {isLoading ? (
              <div className="space-y-3" role="status">
                <span className="sr-only">{t("towTruck.loading")}</span>
                <div className="bg-ink-100 h-20 animate-pulse rounded-2xl" />
                <div className="bg-ink-100 h-32 animate-pulse rounded-2xl" />
              </div>
            ) : !order || !row || !route ? (
              <div className="tow-ws-notice" data-phase="rejected" role="alert">
                <strong>{t(isError ? "towTruck.errorTitle" : "towTruck.orderNotFound")}</strong>
                <span>
                  {t(isError ? "towTruck.previewReadError" : "towTruck.orderNotFoundDesc")}
                </span>
              </div>
            ) : (
              <>
                {isError && (
                  <p className="tow-ws-notice" data-phase="blocked" role="alert">
                    {t("towTruck.stale")}
                  </p>
                )}
                <section
                  className={`tow-ws-card tow-ws-action tow-qp-next ${row.tone === "action" ? "is-actionable" : ""}`}
                  aria-labelledby="tow-qp-next-title"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 id="tow-qp-next-title" className="text-brand-blue text-sm font-bold">
                      {t("towTruck.wsQColAction")}
                    </h3>
                    {row.tone === "action" && (
                      <span className="tow-ws-action-chip">{t("towTruck.wsActionRequired")}</span>
                    )}
                  </div>
                  <p className="text-ink-900 text-sm font-bold">
                    {t(`towTruck.wsQAction_${row.action}`)}
                  </p>
                  <p className="text-ink-500 text-xs leading-5">
                    {t(
                      row.stage === "prepare" && row.fixedPrice
                        ? "towTruck.wsPrepareHintInter"
                        : `towTruck.wsStageText_${row.stage}`,
                    )}
                  </p>
                </section>
                {shownWarnings.length > 0 && (
                  <ul
                    className="tow-ws-notice"
                    data-phase="blocked"
                    aria-label={t("towTruck.p3rRestrictions")}
                  >
                    {shownWarnings.map((key) => (
                      <li key={key}>{t(`towTruck.${key}`)}</li>
                    ))}
                  </ul>
                )}
                <dl className="tow-qp-facts">
                  <div>
                    <dt>{t(order.isInterCity ? "towTruck.f1OriginCity" : "towTruck.wsPickup")}</dt>
                    <dd>
                      <bdi>{route.from ?? t("towTruck.wsAddressMissing")}</bdi>
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {t(order.isInterCity ? "towTruck.f1DestinationCity" : "towTruck.wsDropoff")}
                    </dt>
                    <dd>
                      <bdi>{route.to ?? t("towTruck.wsAddressMissing")}</bdi>
                    </dd>
                  </div>
                  <div>
                    <dt>{t("towTruck.wsCustomer")}</dt>
                    <dd>
                      <bdi>{order.customer ?? t("towTruck.wsNotAvailable")}</bdi>
                    </dd>
                  </div>
                  <div>
                    <dt>{t("towTruck.wsVehicle")}</dt>
                    <dd>
                      <bdi>{vehicle ?? t("towTruck.vehicleMissing")}</bdi>
                      {order.plate && (
                        <span className="text-ink-500">
                          {" · "}
                          <bdi>{order.plate}</bdi>
                        </span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("towTruck.wsQColDriver")}</dt>
                    <dd>
                      {row.driver === "none" || row.driver === "unknown" ? (
                        <span className="text-ink-500">
                          {t(
                            row.driver === "none"
                              ? "towTruck.wsQNoDriver"
                              : "towTruck.wsQDriverUnknown",
                          )}
                        </span>
                      ) : (
                        <>
                          <bdi>{order.driverName ?? t("towTruck.wsQDriverNameMissing")}</bdi>
                          <span className="text-ink-500">
                            {" · "}
                            {t(`towTruck.wsQDriver_${row.driver}`)}
                          </span>
                        </>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("towTruck.wsQAmount")}</dt>
                    <dd className="flex flex-wrap items-center gap-1">
                      {hasAmount ? (
                        <>
                          <bdi>{formatSar(order.total)}</bdi>
                          <SaudiRiyalIcon className="size-3.5" title="SAR" />
                        </>
                      ) : (
                        <span className="text-ink-500">{t("towTruck.wsQNoAmount")}</span>
                      )}
                      {row.stage !== "prepare" && (
                        <span className="text-ink-500">
                          {" · "}
                          {t(`towTruck.wsQPay_${row.payment}`)}
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
                {/* Free-text notes have no verified safety classification; do not silently hide them. */}
                {order.notes && (
                  <section className="tow-qp-notes">
                    <h3>{t("towTruck.notes")}</h3>
                    <p>{order.notes}</p>
                  </section>
                )}
              </>
            )}
          </div>
          <footer className="tow-qp-footer">
            {onRefresh && !isLoading && (
              <Button
                variant="outline"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="min-h-11 gap-1.5"
              >
                <RefreshCw
                  size={15}
                  className={isRefreshing ? "animate-spin" : ""}
                  aria-hidden="true"
                />
                {t(isError || !order ? "towTruck.retry" : "towTruck.refresh")}
              </Button>
            )}
            {showOrder && (
              <Button asChild className="min-h-11 flex-1">
                <Link
                  to={`/admin/tow-truck/${order.id}`}
                  state={{ fromQueue: safeQueueUrl(fromQueue) ?? "/admin/tow-truck" }}
                  onClick={(event) =>
                    handleOrderLinkClick(
                      event,
                      navigate,
                      fromQueue,
                      order.id,
                      "preview",
                      returnScrollY,
                    )
                  }
                >
                  {t("towTruck.wsQpOpen")}
                </Link>
              </Button>
            )}
          </footer>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
