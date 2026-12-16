import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, ExternalLink, HandCoins, Trash2 } from "lucide-react";
import {
  ProviderDataView,
  ProviderEmptyState,
  ProviderStatusPill,
  type ColumnDef,
} from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { TransactionPagination } from "@modules/transactions/components/TransactionPagination";
import { PAYOUT_STATUS, type DealerPayout, type FinanceFilters, type FinanceScope } from "../types";
import { useDealerPayoutsQuery } from "../hooks/useDealerFinanceQueries";
import { formatFinanceCount, formatFinanceDate } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinancePayoutDetailDialog } from "./FinancePayoutDetailDialog";
import { VoidPayoutDialog } from "./VoidPayoutDialog";

const PAGE_SIZE = 20;

interface FinancePayoutsProps {
  scope: FinanceScope;
  filters: FinanceFilters;
  enabled: boolean;
  /** Admin only: allows voiding from the row and from the detail dialog. */
  canManage: boolean;
}

/**
 * Payouts list, newest first (guide §4.1). Voided payouts are listed too:
 * struck through with a "Voided" badge, their void date and reason.
 */
export function FinancePayouts({ scope, filters, enabled, canManage }: FinancePayoutsProps) {
  const { t, i18n } = useTranslation();
  const [pageState, setPageState] = useState({ filters, page: 1 });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [voiding, setVoiding] = useState<DealerPayout | null>(null);
  // Only paid payouts can be voided (guide §4.4, §8.4); dealers never see it.
  const canVoid = (row: DealerPayout) =>
    canManage && scope.kind === "admin" && row.status === PAYOUT_STATUS.Paid;
  const page = pageState.filters === filters ? pageState.page : 1;
  const query = useDealerPayoutsQuery(
    scope,
    { from: filters.from, to: filters.to, pageNumber: page, pageSize: PAGE_SIZE },
    enabled,
  );
  const rows = query.data?.items ?? [];
  const referenceLabel = (row: DealerPayout) =>
    row.reference ?? t("dealerFinance.payouts.noReference");

  const columns: ColumnDef<DealerPayout>[] = [
    {
      key: "paidAt",
      header: t("dealerFinance.payouts.paidAt"),
      primary: true,
      render: (row) => (
        <div className="space-y-1">
          <p className="font-medium">{formatFinanceDate(row.paidAt, i18n.language)}</p>
          <p className="text-xs text-[var(--color-muted)]">
            <bdi>{referenceLabel(row)}</bdi>
          </p>
          {row.status === PAYOUT_STATUS.Voided && (
            <div className="space-y-0.5">
              <ProviderStatusPill label={t("dealerFinance.payouts.voided")} tone="danger" />
              <p className="max-w-64 text-xs break-words text-[var(--color-muted)]">
                {t("dealerFinance.payouts.voidedOn", {
                  date: formatFinanceDate(row.voidedAt, i18n.language),
                })}
                {row.voidReason && (
                  <>
                    {" · "}
                    <bdi>{row.voidReason}</bdi>
                  </>
                )}
              </p>
            </div>
          )}
        </div>
      ),
    },
    {
      key: "amount",
      header: t("dealerFinance.payouts.amount"),
      align: "end",
      render: (row) =>
        row.status === PAYOUT_STATUS.Voided ? (
          <span className="inline-flex flex-col items-end">
            <FinanceMoney
              value={row.amount}
              className="text-[var(--color-muted)] line-through decoration-[var(--color-danger-500)]"
            />
            <span className="sr-only">{t("dealerFinance.payouts.voided")}</span>
          </span>
        ) : (
          <FinanceMoney value={row.amount} className="font-semibold" />
        ),
    },
    {
      key: "settledLines",
      header: t("dealerFinance.payouts.settledLines"),
      align: "center",
      hideOnMobile: true,
      render: (row) => formatFinanceCount(row.settledLines, i18n.language),
    },
    {
      key: "receipt",
      header: t("dealerFinance.payouts.receipt"),
      render: (row) =>
        row.receiptUrl ? (
          <a
            href={row.receiptUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="inline-flex items-center gap-1 text-sm font-medium text-[var(--color-brand-orange)] hover:underline"
          >
            <ExternalLink aria-hidden className="size-3.5" />
            {t("dealerFinance.payouts.viewReceipt")}
          </a>
        ) : (
          <span className="text-xs text-[var(--color-muted)]">
            {t("dealerFinance.payouts.noReceipt")}
          </span>
        ),
    },
  ];

  return (
    <section className="space-y-4" aria-label={t("dealerFinance.payouts.title")}>
      <p role="status" className="text-sm text-[var(--color-muted)]">
        {query.data
          ? t("dealerFinance.payouts.results", {
              count: formatFinanceCount(query.data.totalCount, i18n.language),
            })
          : ""}
      </p>
      {query.isError ? (
        <FinanceErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="min-w-0 overflow-x-auto" aria-busy={query.isFetching}>
          <ProviderDataView
            columns={columns}
            rows={rows}
            getRowKey={(row) => String(row.id)}
            isLoading={query.isPending && enabled}
            onRowClick={(row) => setSelectedId(row.id)}
            rowActions={(row) => (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("dealerFinance.payouts.detailsFor", {
                    reference: referenceLabel(row),
                  })}
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedId(row.id);
                  }}
                >
                  <Eye aria-hidden className="size-4" />
                </Button>
                {canVoid(row) && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="text-[var(--color-danger-600)] hover:bg-[var(--color-danger-50)] hover:text-[var(--color-danger-700)]"
                    aria-label={t("dealerFinance.payouts.voidFor", {
                      reference: referenceLabel(row),
                    })}
                    title={t("dealerFinance.actions.voidPayout")}
                    onClick={(event) => {
                      event.stopPropagation();
                      setVoiding(row);
                    }}
                  >
                    <Trash2 aria-hidden className="size-4" />
                  </Button>
                )}
              </div>
            )}
            emptyState={
              <ProviderEmptyState
                icon={<HandCoins className="h-8 w-8" aria-hidden />}
                title={t("dealerFinance.payouts.empty")}
                description={t("dealerFinance.payouts.emptyHint")}
              />
            }
          />
        </div>
      )}
      {query.data && query.data.totalPages > 1 && (
        <TransactionPagination
          page={query.data.pageNumber}
          totalPages={query.data.totalPages}
          busy={query.isFetching}
          onPage={(next) => setPageState({ filters, page: next })}
        />
      )}
      <FinancePayoutDetailDialog
        scope={scope}
        payoutId={selectedId}
        canManage={canManage}
        onClose={() => setSelectedId(null)}
      />
      {/* Mounted only while open so every void starts with an empty reason. A 409
          (already voided) keeps it open with the message while the list refreshes. */}
      {voiding && (
        <VoidPayoutDialog
          open
          payout={voiding}
          onCancel={() => setVoiding(null)}
          onVoided={() => setVoiding(null)}
        />
      )}
    </section>
  );
}
