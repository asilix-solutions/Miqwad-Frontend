/**
 * @file TowTruckCancelOrderDialog.tsx
 * @description Accessible confirmation dialog for cancelling an IntraCity Tow Truck order.
 * Communicates:
 * 1. Selected order number.
 * 2. Entire order cancellation (not just driver removal).
 * 3. Read-only recovery without replaying uncertain cancellations.
 * 4. Irreversibility.
 * Differentiates destructive confirm from safe cancel/close and guards against duplicate submits.
 */
import { useTranslation } from "react-i18next";
import { AlertCircle, AlertTriangle, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { TowTruckOrder } from "../lib/towTruckModel";
import type { TowTruckCancellation } from "../hooks/useTowTruckCancellation";

interface Props {
  order: TowTruckOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cancellation: TowTruckCancellation;
}

export function TowTruckCancelOrderDialog({ order, open, onOpenChange, cancellation }: Props) {
  const { t, i18n } = useTranslation();

  const { state, busy, isConflict, isUncertain, cancel, reconcile, reset } = cancellation;

  const handleOpenChange = (nextOpen: boolean) => {
    if (busy) return;
    if (!nextOpen) {
      reset();
    }
    onOpenChange(nextOpen);
  };

  const isSuccess = state.phase === "success";

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        size="md"
        className="gap-5 rounded-2xl border-0 bg-white"
        dir={i18n.dir()}
        aria-describedby="cancel-order-dialog-desc"
      >
        <DialogHeader className="pe-8 text-start sm:text-start">
          <div className="flex items-center gap-3">
            <div className="bg-danger-100 text-danger-600 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl">
              <XCircle size={22} aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-brand-blue text-lg font-bold">
                {t("towTruck.cancelOrderTitle")}
              </DialogTitle>
              <span className="text-ink-500 text-sm">
                {t("towTruck.wsOrder")}{" "}
                <bdi className="text-ink-900 font-semibold">{order.number}</bdi>
              </span>
            </div>
          </div>
          <DialogDescription id="cancel-order-dialog-desc" className="sr-only">
            {t("towTruck.cancelOrderDescription", { orderNumber: order.number })}
          </DialogDescription>
        </DialogHeader>

        {/* Content Body */}
        <div className="text-ink-700 space-y-4 text-sm">
          {/* Blocked reason feedback when cancellation cannot be executed */}
          {!isSuccess && !cancellation.canCancel && state.phase === "idle" && (
            <div
              className="border-warning-500/40 bg-warning-50 flex items-start gap-3 rounded-xl border p-4"
              role="alert"
            >
              <AlertCircle
                size={18}
                className="text-warning-500 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-ink-900 font-bold">{t("towTruck.cancelUnavailableTitle")}</p>
                <p className="text-ink-700 text-sm leading-relaxed">
                  {order.paymentCode === 2 || order.paymentStatus === "Paid"
                    ? t("towTruck.cancelBlockedPaid")
                    : order.statusCode === 5 || order.status === "Canceled"
                      ? t("towTruck.cancelBlockedAlreadyCancelled")
                      : !order.paymentStatusValid
                        ? t("towTruck.cancelBlockedUnknownPayment")
                        : t("towTruck.cancelForbidden")}
                </p>
              </div>
            </div>
          )}

          {/* Warning Notices List */}
          {!isSuccess && state.phase !== "conflict" && !isUncertain && cancellation.canCancel && (
            <div className="border-danger-100 bg-danger-50/50 space-y-2.5 rounded-xl border p-4">
              <div className="text-danger-700 flex items-center gap-2 text-xs font-bold">
                <AlertTriangle size={15} className="text-danger-600 shrink-0" aria-hidden="true" />
                <span>{t("towTruck.operationalWarning")}</span>
              </div>
              <ul className="text-ink-700 list-disc space-y-1.5 ps-5 text-sm leading-relaxed">
                <li>{t("towTruck.cancelOrderScopeNotice")}</li>
                <li>{t("towTruck.cancelOrderTripNotice")}</li>
                <li>{t("towTruck.cancelOrderIrreversibleNotice")}</li>
              </ul>
            </div>
          )}

          {/* Feedback & Error States */}
          {isSuccess && (
            <div
              className="border-success-500/30 bg-success-50 flex items-start gap-3 rounded-xl border p-4"
              role="status"
            >
              <CheckCircle2
                size={18}
                className="text-success-500 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-ink-900 font-bold">{t("towTruck.cancelSuccess")}</p>
                <p className="text-ink-700 text-[11px]">{t("towTruck.cancelSuccessHint")}</p>
              </div>
            </div>
          )}

          {isConflict && (
            <div
              className="border-warning-500/40 bg-warning-50 flex items-start gap-3 rounded-xl border p-4"
              role="alert"
            >
              <AlertCircle
                size={18}
                className="text-warning-500 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-ink-900 font-bold">
                  {state.message ? t(`towTruck.${state.message}`) : t("towTruck.cancelBlockedPaid")}
                </p>
                <p className="text-ink-700 text-[11px]">{t("towTruck.cancelConflictRefreshed")}</p>
              </div>
            </div>
          )}

          {isUncertain && (
            <div
              className="border-warning-500/40 bg-warning-50 space-y-3 rounded-xl border p-4"
              role="alert"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  size={18}
                  className="text-warning-500 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="text-ink-900 font-bold">
                    {t(`towTruck.${state.message ?? "cancelUncertain"}`)}
                  </p>
                  <p className="text-ink-700 text-[11px]">{t("towTruck.cancelUncertainHint")}</p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void reconcile()}
                loading={busy}
                className="border-warning-500/60 text-ink-900 hover:bg-warning-500/10 gap-2 text-xs"
              >
                {!busy && <RefreshCw size={13} aria-hidden="true" />}
                <span>{t("towTruck.cancelReconcile")}</span>
              </Button>
            </div>
          )}

          {state.phase === "rejected" && !isConflict && (
            <div
              className="border-danger-200 bg-danger-50 flex items-start gap-3 rounded-xl border p-4"
              role="alert"
            >
              <AlertCircle
                size={18}
                className="text-danger-600 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-danger-700 font-bold">
                  {state.message ? t(`towTruck.${state.message}`) : t("towTruck.cancelValidation")}
                </p>
                <p className="text-[11px]">{t("towTruck.cancelReviewAgain")}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions: the decision first, the safe exit beside it. */}
        <DialogFooter
          className={`grid gap-3 pt-1 ${!isSuccess && !isUncertain ? "sm:grid-cols-2" : "grid-cols-1"}`}
        >
          {!isSuccess && !isUncertain && (
            <Button
              variant="destructive"
              onClick={() => void cancel()}
              loading={busy}
              disabled={!cancellation.canCancel}
              title={
                !cancellation.canCancel
                  ? order.paymentCode === 2 || order.paymentStatus === "Paid"
                    ? t("towTruck.cancelBlockedPaid")
                    : order.statusCode === 5 || order.status === "Canceled"
                      ? t("towTruck.cancelBlockedAlreadyCancelled")
                      : !order.paymentStatusValid
                        ? t("towTruck.cancelBlockedUnknownPayment")
                        : t("towTruck.cancelForbidden")
                  : undefined
              }
              className="w-full gap-2 disabled:pointer-events-auto"
            >
              {!busy && <XCircle size={14} aria-hidden="true" />}
              <span>{t("towTruck.confirmCancelOrder")}</span>
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={busy}
            className="w-full"
          >
            {t(isSuccess || isUncertain ? "towTruck.close" : "towTruck.cancelClose")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
