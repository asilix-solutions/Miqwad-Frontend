import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, FileText, History } from "lucide-react";
import {
  ProviderCard,
  ProviderDataView,
  ProviderSkeleton,
  ProviderEmptyState,
  ProviderStatusPill,
  type ColumnDef,
  type StatusPillTone,
} from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import { TransactionPagination } from "@modules/transactions/components/TransactionPagination";
import {
  ACCOUNT_TRANSACTION_TYPE,
  type AccountTransaction,
  type AccountTransactionType,
  type FinanceFilters,
  type FinanceScope,
} from "../types";
import {
  useAccountPeriodBalancesQuery,
  useAccountTransactionsQuery,
  useFetchAllTransactions,
} from "../hooks/useDealerFinanceQueries";
import { ALL_TRANSACTION_TYPES, normalizeSelection } from "../api/financeMultiFilter";
import { financeErrorKey, financeServerMessages } from "../lib/financeErrors";
import { downloadBlob } from "../lib/downloadBlob";
import { financePdfFileName, renderFinancePdf } from "../lib/financePdf";
import { buildTransactionsReport } from "../lib/financeReports";
import { FinanceChoiceChips } from "./FinanceChoiceChips";
import { formatFinanceCount, formatFinanceDateTime } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceSaleDetailDialog } from "./FinanceSaleDetailDialog";
import { FinancePayoutDetailDialog } from "./FinancePayoutDetailDialog";

const PAGE_SIZE = 20;

const TYPE_META: Record<AccountTransactionType, { key: string; tone: StatusPillTone }> = {
  [ACCOUNT_TRANSACTION_TYPE.Earning]: { key: "earning", tone: "success" },
  [ACCOUNT_TRANSACTION_TYPE.EarningReversed]: { key: "earningReversed", tone: "danger" },
  [ACCOUNT_TRANSACTION_TYPE.Payout]: { key: "payout", tone: "info" },
  [ACCOUNT_TRANSACTION_TYPE.PayoutVoided]: { key: "payoutVoided", tone: "warning" },
};

function isSaleEntry(row: AccountTransaction): boolean {
  return (
    row.type === ACCOUNT_TRANSACTION_TYPE.Earning ||
    row.type === ACCOUNT_TRANSACTION_TYPE.EarningReversed
  );
}

/** The sale or payout a row opens, if the server named one (guide §3.10). */
function rowTarget(
  row: AccountTransaction,
): { kind: "sale"; id: number } | { kind: "payout"; id: number } | null {
  if (isSaleEntry(row)) return row.orderItemId ? { kind: "sale", id: row.orderItemId } : null;
  return row.payoutId ? { kind: "payout", id: row.payoutId } : null;
}

/**
 * Account history with the running balance after each row (guide §3.10).
 * Rows are append-only: a correction is a new row, never an edit. The date
 * range comes from the shared period filter; the type filter (any number of
 * types) is local to this tab.
 */
export function FinanceTransactions({
  scope,
  filters,
  enabled,
  canManage,
  accountName,
}: {
  scope: FinanceScope;
  filters: FinanceFilters;
  enabled: boolean;
  canManage: boolean;
  /** Printed on the PDF (dealer or company name). */
  accountName?: string;
}) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const [types, setTypes] = useState<AccountTransactionType[]>([]);
  const [pageState, setPageState] = useState({ filters, types, page: 1 });
  const [saleId, setSaleId] = useState<number | null>(null);
  const [payoutId, setPayoutId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const fetchAllTransactions = useFetchAllTransactions(scope);
  // Any filter change returns to the first page.
  const page = pageState.filters === filters && pageState.types === types ? pageState.page : 1;
  const transactionFilters = { from: filters.from, to: filters.to, types };
  const query = useAccountTransactionsQuery(
    scope,
    transactionFilters,
    { pageNumber: page, pageSize: PAGE_SIZE },
    enabled,
  );
  const rows = query.data?.items ?? [];
  // Period statement from the ledger: balance before `from` and after `to`.
  const balances = useAccountPeriodBalancesQuery(
    scope,
    { from: filters.from, to: filters.to },
    enabled,
  );

  const open = (row: AccountTransaction) => {
    const target = rowTarget(row);
    if (target?.kind === "sale") setSaleId(target.id);
    if (target?.kind === "payout") setPayoutId(target.id);
  };

  const describe = (row: AccountTransaction) =>
    isSaleEntry(row)
      ? [row.orderNumber, row.productName].filter(Boolean).join(" · ") || "—"
      : (row.payoutReference ?? t("dealerFinance.payouts.noReference"));

  // The PDF holds every row of the filter (all pages), plus the period balances.
  const exportPdf = async () => {
    setExporting(true);
    try {
      const rows = await fetchAllTransactions(transactionFilters);
      const report = buildTransactionsReport(
        {
          t,
          language: i18n.language,
          dir: i18n.dir() === "rtl" ? "rtl" : "ltr",
          accountName,
          from: filters.from,
          to: filters.to,
          types: normalizeSelection(types, ALL_TRANSACTION_TYPES),
          balances: balances.data,
          describe,
        },
        rows,
      );
      const pdf = await renderFinancePdf(report);
      downloadBlob(pdf, financePdfFileName("account-transactions", filters.from, filters.to));
      toast.success(t("dealerFinance.transactions.exportedPdf"));
    } catch (error) {
      const messages = financeServerMessages(error);
      toast.error(messages[0] ?? t(financeErrorKey(error)));
    } finally {
      setExporting(false);
    }
  };

  const columns: ColumnDef<AccountTransaction>[] = [
    {
      key: "entry",
      header: t("dealerFinance.transactions.entry"),
      primary: true,
      render: (row) => {
        const meta = TYPE_META[row.type];
        return (
          <div className="min-w-0 space-y-1">
            <ProviderStatusPill
              label={t(`dealerFinance.transactions.types.${meta.key}`)}
              tone={meta.tone}
            />
            <p className="max-w-64 truncate text-sm font-medium">
              <bdi>{describe(row)}</bdi>
            </p>
            {row.reason && (
              <p className="max-w-64 text-xs break-words text-[var(--color-muted)]">
                <bdi>{row.reason}</bdi>
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: "date",
      header: t("dealerFinance.transactions.date"),
      hideOnMobile: true,
      render: (row) => formatFinanceDateTime(row.effectiveAt, i18n.language),
    },
    {
      key: "amount",
      header: t("dealerFinance.transactions.amount"),
      align: "end",
      render: (row) => (
        <FinanceMoney
          value={row.amount}
          signed
          className={
            row.amount < 0
              ? "font-semibold text-[var(--color-danger-600)]"
              : "font-semibold text-[var(--color-success-500)]"
          }
        />
      ),
    },
    {
      key: "balanceAfter",
      header: t("dealerFinance.transactions.balanceAfter"),
      align: "end",
      render: (row) => <FinanceMoney value={row.balanceAfter} />,
    },
  ];

  return (
    <section className="space-y-4" aria-label={t("dealerFinance.transactions.title")}>
      <ProviderCard>
        <FinanceChoiceChips
          label={t("dealerFinance.transactions.type")}
          allLabel={t("dealerFinance.transactions.allTypes")}
          options={ALL_TRANSACTION_TYPES.map((value) => ({
            value,
            label: t(`dealerFinance.transactions.types.${TYPE_META[value].key}`),
          }))}
          value={types}
          onChange={setTypes}
        />
      </ProviderCard>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-[var(--color-muted)]">
          {query.data
            ? t("dealerFinance.transactions.results", {
                count: formatFinanceCount(query.data.totalCount, i18n.language),
              })
            : ""}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={exporting || !enabled || !query.data || query.data.totalCount === 0}
          onClick={() => void exportPdf()}
        >
          <FileText aria-hidden className="size-4" />
          {exporting
            ? t("dealerFinance.transactions.exporting")
            : t("dealerFinance.transactions.exportPdf")}
        </Button>
      </div>
      <ProviderCard
        aria-label={t("dealerFinance.transactions.periodTitle")}
        aria-busy={balances.isFetching}
      >
        {balances.isError ? (
          <p role="alert" className="text-sm text-[var(--color-muted)]">
            {t("dealerFinance.transactions.periodUnavailable")}
          </p>
        ) : !balances.data ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <ProviderSkeleton key={index} variant="block" width="100%" height={44} />
            ))}
          </div>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ["openingBalance", balances.data.opening, false],
                ["netChange", balances.data.closing - balances.data.opening, true],
                ["closingBalance", balances.data.closing, false],
              ] as const
            ).map(([key, value, signed]) => (
              <div key={key} className="space-y-1">
                <dt className="text-xs text-[var(--color-muted)]">
                  {t(`dealerFinance.transactions.${key}`)}
                </dt>
                <dd className="text-base font-semibold text-[var(--color-ink-body)]">
                  <FinanceMoney
                    value={value}
                    signed={signed}
                    className={!signed && value < 0 ? "text-[var(--color-danger-600)]" : undefined}
                  />
                </dd>
              </div>
            ))}
          </dl>
        )}
        <p className="mt-3 text-xs text-[var(--color-muted)]">
          {t("dealerFinance.transactions.periodHint")}{" "}
          {t("dealerFinance.transactions.balanceAfterHint")}
        </p>
      </ProviderCard>
      {query.isError ? (
        <FinanceErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="min-w-0 overflow-x-auto" aria-busy={query.isFetching}>
          <ProviderDataView
            columns={columns}
            rows={rows}
            getRowKey={(row) => String(row.id)}
            isLoading={query.isPending && enabled}
            onRowClick={(row) => open(row)}
            rowActions={(row) =>
              rowTarget(row) ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("dealerFinance.transactions.open", { entry: describe(row) })}
                  onClick={(event) => {
                    event.stopPropagation();
                    open(row);
                  }}
                >
                  <Eye aria-hidden className="size-4" />
                </Button>
              ) : null
            }
            emptyState={
              <ProviderEmptyState
                icon={<History className="h-8 w-8" aria-hidden />}
                title={t("dealerFinance.transactions.empty")}
                description={t("dealerFinance.transactions.emptyHint")}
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
          onPage={(next) => setPageState({ filters, types, page: next })}
        />
      )}
      <FinanceSaleDetailDialog
        scope={scope}
        line={saleId === null ? null : { orderItemId: saleId }}
        onClose={() => setSaleId(null)}
      />
      <FinancePayoutDetailDialog
        scope={scope}
        payoutId={payoutId}
        canManage={canManage}
        onClose={() => setPayoutId(null)}
      />
    </section>
  );
}
