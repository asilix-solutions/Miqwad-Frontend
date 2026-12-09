import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye, History } from "lucide-react";
import {
  ProviderCard,
  ProviderDataView,
  ProviderSkeleton,
  ProviderEmptyState,
  ProviderSelect,
  ProviderStatusPill,
  type ColumnDef,
  type StatusPillTone,
} from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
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
} from "../hooks/useDealerFinanceQueries";
import { formatFinanceCount, formatFinanceDateTime } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceSaleDetailDialog } from "./FinanceSaleDetailDialog";
import { FinancePayoutDetailDialog } from "./FinancePayoutDetailDialog";

const PAGE_SIZE = 20;
const ALL = "all";

const TYPE_META: Record<AccountTransactionType, { key: string; tone: StatusPillTone }> = {
  [ACCOUNT_TRANSACTION_TYPE.Earning]: { key: "earning", tone: "success" },
  [ACCOUNT_TRANSACTION_TYPE.EarningReversed]: { key: "earningReversed", tone: "danger" },
  [ACCOUNT_TRANSACTION_TYPE.Payout]: { key: "payout", tone: "info" },
  [ACCOUNT_TRANSACTION_TYPE.PayoutVoided]: { key: "payoutVoided", tone: "warning" },
};

const TYPES = Object.values(ACCOUNT_TRANSACTION_TYPE);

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
 * range comes from the shared period filter; the type filter is local.
 */
export function FinanceTransactions({
  scope,
  filters,
  enabled,
  canManage,
}: {
  scope: FinanceScope;
  filters: FinanceFilters;
  enabled: boolean;
  canManage: boolean;
}) {
  const { t, i18n } = useTranslation();
  const typeId = useId();
  const [type, setType] = useState<AccountTransactionType | undefined>(undefined);
  const [pageState, setPageState] = useState({ filters, type, page: 1 });
  const [saleId, setSaleId] = useState<number | null>(null);
  const [payoutId, setPayoutId] = useState<number | null>(null);
  // Any filter change returns to the first page.
  const page = pageState.filters === filters && pageState.type === type ? pageState.page : 1;
  const query = useAccountTransactionsQuery(
    scope,
    { from: filters.from, to: filters.to, type, pageNumber: page, pageSize: PAGE_SIZE },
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p role="status" className="text-sm text-[var(--color-muted)]">
          {query.data
            ? t("dealerFinance.transactions.results", {
                count: formatFinanceCount(query.data.totalCount, i18n.language),
              })
            : ""}
        </p>
        <div className="w-56">
          <ProviderSelect
            id={typeId}
            label={t("dealerFinance.transactions.type")}
            value={type ? String(type) : ALL}
            options={[
              { value: ALL, label: t("dealerFinance.transactions.allTypes") },
              ...TYPES.map((value) => ({
                value: String(value),
                label: t(`dealerFinance.transactions.types.${TYPE_META[value].key}`),
              })),
            ]}
            onValueChange={(next) => setType(TYPES.find((value) => String(value) === next))}
          />
        </div>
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
          onPage={(next) => setPageState({ filters, type, page: next })}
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
