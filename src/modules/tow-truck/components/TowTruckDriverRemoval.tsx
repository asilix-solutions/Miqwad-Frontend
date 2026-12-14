/**
 * @file TowTruckDriverRemoval.tsx
 * @description Driver removal UI for the order workspace: the confirmation dialog
 * and the outcome notice. All mutation, journal and reconcile logic stays in
 * `useDriverOperations` / `lib/driverOperations.ts` (PR #103/#104 behaviour);
 * this file only renders it.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog } from "radix-ui";
import { AlertTriangle, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DriverOperations } from "../hooks/useDriverOperations";
import type { DriverProposal } from "../lib/driverOperations";
import type { TowTruckOrder } from "../lib/towTruckModel";

/** Outcome of the latest driver operation, with read-only recovery when uncertain. */
export function TowTruckDriverOperationFeedback({ operations }: { operations: DriverOperations }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const wasBusy = useRef(false);
  // Move focus to the outcome once a submission or recovery finishes.
  useEffect(() => {
    if (wasBusy.current && !operations.busy) box.current?.focus();
    wasBusy.current = operations.busy;
  }, [operations.busy]);
  if (!operations.state.message) return null;
  const { phase, operation } = operations.state;
  return (
    <div
      ref={box}
      tabIndex={-1}
      className="tow-ws-notice"
      data-phase={phase}
      role={phase === "rejected" ? "alert" : "status"}
      aria-atomic="true"
    >
      <p>{t(`towTruck.${operations.state.message}`)}</p>
      {operations.state.refreshFailed && <p>{t("towTruck.opsRejectedRefresh")}</p>}
      {operations.state.financialWarning && <p>{t("towTruck.opsFinancialWarning")}</p>}
      {operation && !operations.authorized(operation.kind) && <p>{t("towTruck.opsForbidden")}</p>}
      {["uncertain", "accepted"].includes(phase) && operations.state.operation && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            loading={operations.busy}
            disabled={operations.busy || !operations.authorized(operations.state.operation.kind)}
            onClick={() => void operations.recover()}
          >
            {t("towTruck.checkOutcome")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={operations.busy}
            onClick={() => operations.dismiss()}
          >
            {t("towTruck.dismissLock")}
          </Button>
        </div>
      )}
    </div>
  );
}

interface RemoveDialogProps {
  order: TowTruckOrder;
  stale: boolean;
  operations: DriverOperations;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Mounted only while open, so each opening takes a fresh review snapshot. */
export function TowTruckRemoveDriverDialog(props: RemoveDialogProps) {
  return props.open && props.order.driverId ? <RemoveDriverDialogBody {...props} /> : null;
}

function RemoveDriverDialogBody({
  order,
  stale,
  operations,
  open,
  onOpenChange,
}: RemoveDialogProps) {
  const { t, i18n } = useTranslation();
  const cancel = useRef<HTMLButtonElement>(null);
  // Review snapshot is taken when the dialog opens; any later change to the
  // order invalidates it (same rule as before the redesign).
  const [proposal, setProposal] = useState<DriverProposal>(() => ({
    kind: "remove",
    orderId: order.id,
    driverId: order.driverId ?? "",
    driverName: order.driverName ?? "",
    orderNumber: order.number,
    snapshot: order.operationSnapshot,
  }));

  const conflict = operations.mutationConflict({ kind: "remove", orderId: order.id });
  const changed = proposal.snapshot !== order.operationSnapshot || stale;
  const needsRisk = order.removalPayment !== "pending";
  const blocked =
    changed ||
    conflict ||
    operations.locked ||
    !operations.authorized("remove") ||
    (needsRisk && !proposal.riskConfirmed);

  const submit = async () => {
    if (blocked) return;
    await operations.submit(proposal);
    onOpenChange(false);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && operations.busy) return;
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-5 rounded-2xl bg-white p-6 shadow-lg outline-none"
          dir={i18n.dir()}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.getElementById("tow-offer-card")?.focus();
          }}
          onPointerDownOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            if (operations.busy) event.preventDefault();
          }}
        >
          <div className="flex items-start gap-3">
            <span className="bg-danger-50 text-danger-600 flex size-10 shrink-0 items-center justify-center rounded-xl">
              <UserMinus size={20} aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <Dialog.Title className="text-brand-blue text-lg font-bold">
                {t(
                  `towTruck.${order.removalPayment === "paid" ? "opsRemovePaidTitle" : "opsRemoveTitle"}`,
                )}
              </Dialog.Title>
              <Dialog.Description className="text-ink-500 text-sm leading-relaxed">
                {t(
                  `towTruck.${order.removalPayment === "paid" ? "opsRemovePaidHint" : order.removalPayment === "pending" ? "opsRemoveHint" : "opsRemoveUnknownHint"}`,
                )}
              </Dialog.Description>
            </div>
          </div>

          <dl className="border-ink-200 bg-ink-50/60 grid grid-cols-2 gap-3 rounded-xl border p-4 text-sm">
            <div>
              <dt className="text-ink-500 text-xs">{t("towTruck.driver")}</dt>
              <dd className="text-ink-900 font-semibold">
                {order.driverName || t("towTruck.driverMissing")}
              </dd>
            </div>
            <div>
              <dt className="text-ink-500 text-xs">{t("towTruck.payment")}</dt>
              <dd className="text-ink-900 font-semibold">
                {t(
                  `towTruck.${order.removalPayment === "paid" ? "opsPaid" : order.removalPayment === "pending" ? "paymentPending" : "paymentUnknown"}`,
                )}
              </dd>
            </div>
          </dl>

          {needsRisk && (
            <label className="border-warning-500/40 bg-warning-50 text-ink-900 flex items-start gap-2.5 rounded-xl border p-3 text-xs leading-relaxed">
              <input
                type="checkbox"
                className="accent-brand-orange mt-0.5 size-4"
                checked={proposal.riskConfirmed ?? false}
                disabled={operations.busy}
                onChange={(event) =>
                  setProposal({ ...proposal, riskConfirmed: event.target.checked })
                }
              />
              {t("towTruck.opsRiskConfirm")}
            </label>
          )}
          {conflict && (
            <p className="text-danger-600 text-xs" role="alert">
              {t("towTruck.opsMutationConflict")}
            </p>
          )}
          {changed && (
            <p className="text-danger-600 flex items-center gap-1.5 text-xs" role="alert">
              <AlertTriangle size={14} aria-hidden="true" />
              {t("towTruck.opsChanged")}
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button
              variant="destructive"
              className="w-full"
              loading={operations.busy}
              disabled={blocked}
              onClick={() => void submit()}
            >
              {t("towTruck.opsConfirm_remove")}
            </Button>
            <Button
              ref={cancel}
              variant="outline"
              className="w-full"
              disabled={operations.busy}
              onClick={() => onOpenChange(false)}
            >
              {t("towTruck.opsCancel")}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
