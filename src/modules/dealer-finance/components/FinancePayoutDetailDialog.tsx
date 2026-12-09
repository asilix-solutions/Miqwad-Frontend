import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, Trash2 } from "lucide-react";
import { ProviderDialog, ProviderSkeleton, ProviderStatusPill } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { PAYOUT_STATUS, type FinanceScope } from "../types";
import { useDealerPayoutDetailQuery } from "../hooks/useDealerFinanceQueries";
import { formatFinanceDate, formatFinanceDateTime } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceAllocationsTable } from "./FinanceAllocationsTable";
import { VoidPayoutDialog } from "./VoidPayoutDialog";

/** Payout details with its allocations; Admin may void it (guide §4.2, §4.4). */
export function FinancePayoutDetailDialog({
  scope,
  payoutId,
  canManage,
  onClose,
}: {
  scope: FinanceScope;
  payoutId: number | null;
  canManage: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const query = useDealerPayoutDetailQuery(scope, payoutId);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const payout = query.data;
  const isVoided = payout?.status === PAYOUT_STATUS.Voided;
  // Already-voided payouts have no void action (guide §4.4).
  const canVoid = canManage && scope.kind === "admin" && payout !== undefined && !isVoided;
  // Kept mounted after a refetch flips the payout to Voided, so the outcome
  // (success, 409 already voided, uncertain) stays readable until closed.
  const voidDialogAllowed = canManage && scope.kind === "admin" && payout !== undefined;

  return (
    <>
      <ProviderDialog
        open={payoutId !== null && !confirmVoid}
        onOpenChange={(open) => !open && onClose()}
        title={t("dealerFinance.payouts.detailTitle")}
        description={t("dealerFinance.payouts.detailDescription")}
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            {canVoid ? (
              <Button type="button" variant="destructive" onClick={() => setConfirmVoid(true)}>
                <Trash2 aria-hidden className="size-4" />
                {t("dealerFinance.actions.voidPayout")}
              </Button>
            ) : (
              <span />
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              {t("dealerFinance.payouts.close")}
            </Button>
          </div>
        }
      >
        {query.isError ? (
          <FinanceErrorPanel error={query.error} />
        ) : !payout ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <ProviderSkeleton key={index} variant="line" width="90%" height={14} />
            ))}
          </div>
        ) : (
          <div className="space-y-5">
            {isVoided && (
              <div
                role="status"
                className="space-y-1 rounded-[var(--radius-md)] border border-[var(--color-danger-200)] bg-[var(--color-danger-50)] p-3 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <ProviderStatusPill label={t("dealerFinance.payouts.voided")} tone="danger" />
                  <span className="text-[var(--color-ink-body)]">
                    {t("dealerFinance.payouts.voidedOn", {
                      date: formatFinanceDateTime(payout.voidedAt, i18n.language),
                    })}
                  </span>
                </div>
                {payout.voidReason && (
                  <p className="break-words text-[var(--color-ink-body)]">
                    {t("dealerFinance.payouts.voidReason")}: <bdi>{payout.voidReason}</bdi>
                  </p>
                )}
                <p className="text-xs text-[var(--color-muted)]">
                  {t("dealerFinance.payouts.voidedAllocationsNote")}
                </p>
              </div>
            )}
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-[var(--color-muted)]">
                  {t("dealerFinance.payouts.amount")}
                </dt>
                <dd className="text-lg font-bold text-[var(--color-ink-body)]">
                  <FinanceMoney
                    value={payout.amount}
                    className={isVoided ? "text-[var(--color-muted)] line-through" : undefined}
                  />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">
                  {t("dealerFinance.payouts.paidAt")}
                </dt>
                <dd className="text-sm font-medium">
                  {formatFinanceDateTime(payout.paidAt, i18n.language)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--color-muted)]">
                  {t("dealerFinance.payouts.reference")}
                </dt>
                <dd className="text-sm font-medium break-all">
                  <bdi>{payout.reference ?? t("dealerFinance.payouts.noReference")}</bdi>
                </dd>
              </div>
              {payout.notes && (
                <div className="col-span-2 sm:col-span-3">
                  <dt className="text-xs text-[var(--color-muted)]">
                    {t("dealerFinance.payouts.notes")}
                  </dt>
                  <dd className="text-sm break-words whitespace-pre-line">
                    <bdi>{payout.notes}</bdi>
                  </dd>
                </div>
              )}
            </dl>
            <div className="flex flex-wrap items-center gap-3">
              {payout.receiptUrl ? (
                <a
                  href={payout.receiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-brand-orange)] hover:underline"
                >
                  <ExternalLink aria-hidden className="size-3.5" />
                  {t("dealerFinance.payouts.viewReceipt")}
                </a>
              ) : (
                <span className="text-xs text-[var(--color-muted)]">
                  {t("dealerFinance.payouts.noReceipt")}
                </span>
              )}
              <span className="text-xs text-[var(--color-muted)]">
                {t("dealerFinance.payouts.createdAt", {
                  date: formatFinanceDate(payout.createdAt, i18n.language),
                })}
              </span>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[var(--color-ink-body)]">
                {t("dealerFinance.payouts.allocations")}
              </h3>
              <FinanceAllocationsTable allocations={payout.allocations} />
            </div>
          </div>
        )}
      </ProviderDialog>
      {/* Mounted only while open so every void starts with an empty reason. */}
      {voidDialogAllowed && payout && confirmVoid && (
        <VoidPayoutDialog
          open
          payout={payout}
          onCancel={() => setConfirmVoid(false)}
          onVoided={() => {
            setConfirmVoid(false);
            onClose();
          }}
        />
      )}
    </>
  );
}
