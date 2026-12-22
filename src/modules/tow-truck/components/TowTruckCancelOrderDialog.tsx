/**
 * @file TowTruckCancelOrderDialog.tsx
 * @description Accessible confirmation dialog for cancelling an IntraCity Tow Truck order.
 * Communicates:
 * 1. Selected order number.
 * 2. Entire order cancellation (not just driver removal).
 * 3. Read-only recovery without replaying uncertain cancellations.
 * 4. Irreversibility.
 * 5. Paid order: an optional cancellation fee (SAR, 0..total). Empty applies the
 *    status fee rule, previewed here; with no active rule a fee is required.
 *    Shows the amount refunded; a Canceled + Paid order retries a failed refund.
 * Differentiates destructive confirm from safe cancel/close and guards against duplicate submits.
 */
import { useState } from "react";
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
import { SaudiRiyalIcon } from "@shared/components/icons/SaudiRiyalIcon";
import type { TowTruckOrder } from "../lib/towTruckModel";
import {
  cancellationBlockedKey,
  resolveCancellationFee,
  type FeeRuleAvailability,
} from "../lib/cancellationModel";
import { isFeeRuleStatus, ruleFee } from "../api/cancellationFeeRulesApi";
import { useCancellationFeeRulesQuery } from "../hooks/useCancellationFeeRules";
import { orderStatusFromNumber } from "@modules/orders/lib/orderEnums";
import { normalizeArabicNumerals } from "../lib/dispatchModel";
import { formatSar } from "../lib/orderJourney";
import type { TowTruckCancellation } from "../hooks/useTowTruckCancellation";

interface Props {
  order: TowTruckOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cancellation: TowTruckCancellation;
}

export function TowTruckCancelOrderDialog({ order, open, onOpenChange, cancellation }: Props) {
  const { t, i18n } = useTranslation();

  const { state, busy, isConflict, isUncertain, cancel, reconcile, reset, eligibility } =
    cancellation;
  const [feeInput, setFeeInput] = useState(() =>
    order.cancellationFee !== null ? String(order.cancellationFee) : "",
  );
  const [feeTouched, setFeeTouched] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (busy) return;
    if (!nextOpen) {
      reset();
      setFeeTouched(false);
      setFeeInput(order.cancellationFee !== null ? String(order.cancellationFee) : "");
    }
    onOpenChange(nextOpen);
  };

  const isSuccess = state.phase === "success";
  const paid = eligibility.eligible && eligibility.paid;
  const refundRetry = eligibility.eligible && eligibility.refundRetry;
  // The status rule only matters for a first paid cancellation (a retry reuses the saved fee).
  const ruleStatus = isFeeRuleStatus(order.statusCode) ? order.statusCode : null;
  const rules = useCancellationFeeRulesQuery(open && paid && !refundRetry);
  const statusRule = rules.data?.find((rule) => rule.orderStatus === ruleStatus);
  const activeRule = statusRule?.isActive ? statusRule : null;
  const feeRule: FeeRuleAvailability =
    refundRetry || !rules.isSuccess ? "unknown" : activeRule ? "active" : "none";
  const ruleAmount = activeRule ? ruleFee(order.total, activeRule.percentage) : null;
  const choice = paid ? resolveCancellationFee(feeInput, order.total, feeRule) : null;
  const effectiveFee = choice?.valid ? (choice.fee ?? ruleAmount) : null;
  const feeError =
    choice && !choice.valid && (feeTouched || state.message === "cancelFeeInvalid")
      ? choice.reason
      : null;
  const refund = effectiveFee !== null && order.total !== null ? order.total - effectiveFee : null;
  const statusName = ruleStatus ? t(`towTruck.fltStatus_${orderStatusFromNumber(ruleStatus)}`) : "";
  const feeHelpKey = refundRetry
    ? "cancelFeeRetryHelp"
    : activeRule
      ? "cancelFeeRuleHelp"
      : feeRule === "none"
        ? "cancelFeeNoRuleHelp"
        : rules.isFetching && !feeInput.trim()
          ? "cancelFeeRuleLoading"
          : "cancelFeeHelp";
  const blockedText = t(`towTruck.${cancellationBlockedKey(order)}`);
  const showForm =
    !isSuccess && state.phase !== "conflict" && !isUncertain && cancellation.canCancel;

  const submit = () => {
    setFeeTouched(true);
    void cancel(feeInput, feeRule);
  };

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
                <p className="text-ink-700 text-sm leading-relaxed">{blockedText}</p>
              </div>
            </div>
          )}

          {/* Warning Notices List */}
          {showForm && (
            <div className="border-danger-100 bg-danger-50/50 space-y-2.5 rounded-xl border p-4">
              <div className="text-danger-700 flex items-center gap-2 text-xs font-bold">
                <AlertTriangle size={15} className="text-danger-600 shrink-0" aria-hidden="true" />
                <span>{t("towTruck.operationalWarning")}</span>
              </div>
              <ul className="text-ink-700 list-disc space-y-1.5 ps-5 text-sm leading-relaxed">
                {refundRetry ? (
                  <li>{t("towTruck.cancelRefundRetryNotice")}</li>
                ) : (
                  <>
                    <li>{t("towTruck.cancelOrderScopeNotice")}</li>
                    <li>
                      {t(paid ? "towTruck.cancelPaidTripNotice" : "towTruck.cancelOrderTripNotice")}
                    </li>
                    <li>{t("towTruck.cancelOrderIrreversibleNotice")}</li>
                  </>
                )}
              </ul>
            </div>
          )}

          {/* Paid order: the fee kept by Miqwad; the rest is refunded through Tap. */}
          {showForm && paid && (
            <div className="space-y-2">
              <label htmlFor="tow-cancel-fee" className="text-ink-900 block text-sm font-semibold">
                {t("towTruck.cancelFeeLabel")}
                {feeRule !== "none" && (
                  <span className="text-ink-500 ms-1.5 text-xs font-normal">
                    ({t("towTruck.cancelFeeOptional")})
                  </span>
                )}
              </label>
              <div className="focus-within:border-brand-blue focus-within:ring-brand-blue/15 has-[input[aria-invalid=true]]:border-danger-500 border-ink-200 flex h-12 items-center justify-between gap-3 rounded-[10px] border bg-white px-4 focus-within:ring-[3px]">
                <input
                  id="tow-cancel-fee"
                  value={feeInput}
                  onChange={(event) => setFeeInput(normalizeArabicNumerals(event.target.value))}
                  onBlur={() => setFeeTouched(true)}
                  disabled={busy}
                  inputMode="decimal"
                  dir="ltr"
                  autoComplete="off"
                  placeholder={ruleAmount !== null ? formatSar(ruleAmount) : "0.00"}
                  aria-required={feeRule === "none"}
                  aria-invalid={!!feeError}
                  aria-describedby="tow-cancel-fee-help"
                  className="text-brand-blue placeholder:text-ink-300 w-full min-w-0 bg-transparent text-lg font-bold outline-none disabled:cursor-not-allowed"
                />
                <SaudiRiyalIcon className="text-ink-500 size-4 shrink-0" title="SAR" />
              </div>
              <p
                id="tow-cancel-fee-help"
                className={`text-[11px] ${feeError ? "text-danger-600" : "text-ink-500"}`}
              >
                {t(`towTruck.${feeError ?? feeHelpKey}`, {
                  total: formatSar(order.total),
                  status: statusName,
                  percent: activeRule?.percentage,
                  fee: formatSar(ruleAmount),
                })}
              </p>
              {refund !== null && (
                <p className="bg-ink-50 text-ink-900 flex items-center justify-between gap-3 rounded-[10px] px-4 py-3 text-sm">
                  <span>{t("towTruck.cancelRefundAmount")}</span>
                  <span className="flex items-center gap-1.5 font-bold">
                    <bdi dir="ltr">{formatSar(refund)}</bdi>
                    <SaudiRiyalIcon className="text-ink-500 size-4" title="SAR" />
                  </span>
                </p>
              )}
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
                  {state.serverMessage ?? t(`towTruck.${state.message ?? "cancelConflict"}`)}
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
                  {state.serverMessage ??
                    (state.message
                      ? t(`towTruck.${state.message}`)
                      : t("towTruck.cancelValidation"))}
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
              onClick={submit}
              loading={busy}
              disabled={!cancellation.canCancel}
              title={!cancellation.canCancel ? blockedText : undefined}
              className="w-full gap-2 disabled:pointer-events-auto"
            >
              {!busy && <XCircle size={14} aria-hidden="true" />}
              <span>
                {t(refundRetry ? "towTruck.cancelRetryRefund" : "towTruck.confirmCancelOrder")}
              </span>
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
