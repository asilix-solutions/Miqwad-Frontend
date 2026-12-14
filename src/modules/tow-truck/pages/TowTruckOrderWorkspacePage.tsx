/**
 * @file TowTruckOrderWorkspacePage.tsx
 * @description Dedicated Full Order Workspace route page for Tow Truck Center.
 * Route-addressable at `/admin/tow-truck/:orderId`.
 * Provides generous width, comfortable information hierarchy, draft safety guards,
 * and seamless back navigation to preserved queue state.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useBeforeUnload, useBlocker, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertCircle, ArrowLeft, ArrowRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTowTruckDetail } from "../hooks/useTowTruckQueries";
import { useDriverOperations } from "../hooks/useDriverOperations";
import { useTowTruckCancellation } from "../hooks/useTowTruckCancellation";
import { TowTruckOrderWorkspace } from "../components/TowTruckOrderWorkspace";
import { readFailureMessage } from "../lib/assignmentFeedback";
import { isArabicLanguage } from "@modules/vehicles/lib/modelLocalization";
import { queueReturnDestination, readQueueReturn } from "../lib/queueContinuity";
import "../towTruck.css";

function WorkspaceLoading() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-[1200px] animate-pulse space-y-6 py-4" role="status">
      <span className="sr-only">{t("towTruck.loadingDetail")}</span>
      <div className="bg-ink-100 h-10 w-56 rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,404px)_minmax(0,1fr)] lg:gap-12">
        <div className="space-y-4">
          <div className="border-ink-200 h-[520px] rounded-[20px] border bg-white" />
          <div className="border-ink-200 h-44 rounded-[20px] border bg-white" />
        </div>
        <div className="space-y-4">
          <div className="border-ink-200 h-64 rounded-[20px] border bg-white" />
          <div className="border-ink-200 h-56 rounded-[20px] border bg-white" />
        </div>
      </div>
    </div>
  );
}

export function TowTruckOrderWorkspacePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const isAr = isArabicLanguage(i18n.language);

  const { orderId } = useParams<{ orderId: string }>();
  const validId = !!orderId && /^[1-9]\d*$/.test(orderId) && Number.isSafeInteger(Number(orderId));

  const detail = useTowTruckDetail(validId ? orderId : undefined);
  const operations = useDriverOperations(validId ? (orderId as string) : "");
  const cancellation = useTowTruckCancellation(detail.data, validId ? orderId : undefined);

  const [assignmentDirty, setAssignmentDirty] = useState(false);
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);

  const dirty = assignmentDirty;
  const busy = assignmentBusy || operations.busy || cancellation.busy;

  const stayButton = useRef<HTMLButtonElement>(null);

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (dirty || busy) && currentLocation.pathname !== nextLocation.pathname,
  );

  useBeforeUnload(
    useCallback(
      (event) => {
        if (dirty || busy) event.preventDefault();
      },
      [dirty, busy],
    ),
  );

  useEffect(() => {
    if (blocker.state === "blocked") {
      stayButton.current?.focus();
    }
  }, [blocker.state]);

  useEffect(() => {
    if (blocker.state === "blocked" && !busy && !dirty) {
      blocker.proceed();
    }
  }, [blocker, busy, dirty]);

  const handleBackToQueue = () => {
    if (busy) return;
    // fromQueue is legacy-compatible, but may never redirect outside a real queue route.
    const destination = queueReturnDestination(location.state);
    navigate(destination, {
      replace: true,
      state: { towQueueReturn: readQueueReturn(location.state), focusQueueHeading: true },
    });
  };

  const handleRefresh = () => {
    if (validId) {
      void detail.refetch();
    }
  };

  if (!validId) {
    return (
      <div className="tow-workspace mx-auto max-w-4xl px-4 py-12" dir={i18n.dir()}>
        <div
          className="border-danger-200 space-y-4 rounded-2xl border bg-white p-8 text-center shadow-sm"
          role="alert"
        >
          <AlertCircle size={44} className="text-danger-500 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-ink-900 text-lg font-bold">{t("towTruck.invalidOrder")}</h2>
            <p className="text-ink-500 text-sm">{t("towTruck.invalidLink")}</p>
          </div>
          <Button
            variant="outline"
            onClick={handleBackToQueue}
            className="gap-2 text-xs font-semibold"
          >
            {isAr ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
            <span>{t("towTruck.backToQueue")}</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="tow-workspace space-y-6 pb-16" dir={i18n.dir()}>
      {/* Leaving with unsent changes: a modal confirmation the operator cannot miss. */}
      <Dialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => !open && blocker.state === "blocked" && blocker.reset()}
      >
        <DialogContent
          size="sm"
          dir={i18n.dir()}
          className="gap-5 rounded-2xl border-0 bg-white"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            stayButton.current?.focus();
          }}
        >
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle className="text-brand-blue flex items-center gap-2 text-lg font-bold">
              <AlertCircle size={20} className="text-warning-500 shrink-0" aria-hidden="true" />
              {t(busy ? "towTruck.leaveBusyTitle" : "towTruck.leaveTitle")}
            </DialogTitle>
            <DialogDescription className="text-ink-500 text-sm leading-relaxed">
              {t(busy ? "towTruck.assignmentStay" : "towTruck.discardPrompt")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button ref={stayButton} onClick={() => blocker.reset?.()} className="w-full">
              {t("towTruck.keepDraft")}
            </Button>
            {!busy && (
              <Button
                variant="outline"
                className="border-danger-500/40 text-danger-600 hover:bg-danger-50 w-full"
                onClick={() => {
                  setAssignmentDirty(false);
                  blocker.proceed?.();
                }}
              >
                {t("towTruck.discardDraft")}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Uncertain Cancellation Outcome Banner */}
      {cancellation.isUncertain && (
        <div
          className="border-warning-500/40 bg-warning-50 flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 shadow-sm"
          role="alert"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              size={20}
              className="text-warning-500 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="text-ink-900 text-xs font-bold">
                {t(`towTruck.${cancellation.state.message ?? "cancelUncertain"}`)}
              </p>
              <p className="text-ink-700 text-[11px]">{t("towTruck.cancelUncertainHint")}</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void cancellation.reconcile()}
            loading={cancellation.busy}
            className="border-warning-500/60 text-ink-900 hover:bg-warning-500/10 ms-auto gap-1.5 text-xs"
          >
            {!cancellation.busy && <RefreshCw size={13} aria-hidden="true" />}
            <span>{t("towTruck.cancelReconcile")}</span>
          </Button>
        </div>
      )}

      {/* Loading State */}
      {detail.isPending ? (
        <WorkspaceLoading />
      ) : detail.isError ? (
        <div
          className="border-danger-200 space-y-4 rounded-2xl border bg-white p-8 text-center shadow-sm"
          role="alert"
        >
          <AlertCircle size={44} className="text-danger-500 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-ink-900 text-lg font-bold">{t("towTruck.errorTitle")}</h2>
            <p className="text-ink-500 text-sm">
              {t(`towTruck.${readFailureMessage(detail.error)}`)}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3">
            <Button
              variant="outline"
              onClick={handleBackToQueue}
              className="gap-2 text-xs font-semibold"
            >
              {isAr ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
              <span>{t("towTruck.backToQueue")}</span>
            </Button>
            <Button
              variant="default"
              onClick={handleRefresh}
              className="bg-brand-blue hover:bg-brand-700 gap-2 text-xs font-semibold"
            >
              <RefreshCw size={14} />
              <span>{t("towTruck.retry")}</span>
            </Button>
          </div>
        </div>
      ) : detail.data ? (
        <TowTruckOrderWorkspace
          order={detail.data}
          operations={operations}
          cancellation={cancellation}
          isFetching={detail.isFetching}
          stale={detail.isError || detail.isFetching}
          dataUpdatedAt={detail.dataUpdatedAt}
          onBack={handleBackToQueue}
          onRefresh={handleRefresh}
          cancelDialogOpen={cancelDialogOpen}
          setCancelDialogOpen={setCancelDialogOpen}
          onAssignmentDirtyChange={setAssignmentDirty}
          onAssignmentBusyChange={setAssignmentBusy}
        />
      ) : null}
    </div>
  );
}
