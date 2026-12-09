import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AlertTriangle, HandCoins, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@shared/components/DataTable";
import { EmptyState } from "@shared/components/feedback/EmptyState";
import { TransactionPagination } from "@modules/transactions/components/TransactionPagination";
import type { DealerToPay } from "../types";
import { useDealersToPayQuery } from "../hooks/useDealerFinanceQueries";
import { formatFinanceCount, formatFinanceDate } from "../lib/financeFormat";
import { dealerDisplayName } from "../lib/dealerName";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { RecordPayoutDialog } from "./RecordPayoutDialog";

const PAGE_SIZE = 20;

/**
 * Admin accounts payable (guide §3.9): calculated balance due per dealer, oldest
 * unpaid first, with aging buckets. Row actions: record payout / open account /
 * view payouts.
 */
export function DealersToPayPanel() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [payoutFor, setPayoutFor] = useState<DealerToPay | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const query = useDealersToPayQuery(page, PAGE_SIZE);
  const name = (row: DealerToPay) => dealerDisplayName(row, t);

  const columns: DataTableColumn<DealerToPay>[] = [
    {
      key: "dealer",
      header: t("dealerFinance.admin.dealer"),
      className: "max-w-64 whitespace-normal",
      render: (row) => (
        <div className="min-w-0 space-y-1">
          <bdi className="block font-medium break-words">{name(row)}</bdi>
          <span className="block text-xs text-[var(--color-muted)]">
            {t("dealerFinance.admin.oldestUnpaid")}:{" "}
            {formatFinanceDate(row.oldestUnpaidSince, i18n.language)}
          </span>
          {row.unpaidOver90Days > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger-50)] px-2 py-0.5 text-xs font-medium text-[var(--color-danger-600)]">
              <AlertTriangle aria-hidden className="size-3" />
              {t("dealerFinance.admin.over90Flag")}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "balanceDue",
      header: t("dealerFinance.admin.balanceDue"),
      render: (row) =>
        row.balanceDue < 0 ? (
          <div className="space-y-0.5">
            <FinanceMoney
              value={Math.abs(row.balanceDue)}
              className="font-semibold text-[var(--color-danger-600)]"
            />
            <span className="block text-xs text-[var(--color-danger-600)]">
              {t("dealerFinance.balance.owedToMiqwad")}
            </span>
          </div>
        ) : (
          <FinanceMoney value={row.balanceDue} className="font-semibold" />
        ),
    },
    {
      key: "pendingDelivery",
      header: t("dealerFinance.admin.pendingDelivery"),
      render: (row) => (
        <FinanceMoney value={row.pendingDelivery} className="text-[var(--color-muted)]" />
      ),
    },
    {
      key: "aging",
      header: t("dealerFinance.admin.aging"),
      render: (row) => (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
          {(
            [
              ["days0To30", row.unpaid0To30Days],
              ["days31To60", row.unpaid31To60Days],
              ["days61To90", row.unpaid61To90Days],
              ["over90", row.unpaidOver90Days],
            ] as const
          ).map(([key, amount]) => (
            <div
              key={key}
              className={
                key === "over90" && amount > 0
                  ? "font-semibold text-[var(--color-danger-600)]"
                  : "text-[var(--color-ink-secondary)]"
              }
            >
              <dt className="text-[var(--color-muted)]">{t(`dealerFinance.admin.${key}`)}</dt>
              <dd>
                <FinanceMoney value={amount} />
              </dd>
            </div>
          ))}
        </dl>
      ),
    },
    {
      key: "actions",
      header: t("dealerFinance.admin.actions"),
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <Button
            type="button"
            size="sm"
            disabled={row.balanceDue <= 0}
            onClick={(event) => {
              trigger.current = event.currentTarget;
              setPayoutFor(row);
            }}
            aria-label={`${t("dealerFinance.actions.recordPayout")} — ${name(row)}`}
          >
            <HandCoins aria-hidden className="size-4" />
            {t("dealerFinance.actions.recordPayout")}
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link
              to={`/admin/transactions/dealers/${row.dealerId}`}
              state={{ dealerName: row.dealerName }}
              aria-label={`${t("dealerFinance.actions.viewDealer")} — ${name(row)}`}
            >
              {t("dealerFinance.actions.viewDealer")}
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link
              to={`/admin/transactions/dealers/${row.dealerId}?tab=payouts`}
              state={{ dealerName: row.dealerName }}
              aria-label={`${t("dealerFinance.actions.viewPayouts")} — ${name(row)}`}
            >
              {t("dealerFinance.actions.viewPayouts")}
            </Link>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex items-start gap-3">
        <Wallet aria-hidden className="mt-1 size-6 shrink-0 text-[var(--color-brand-blue)]" />
        <div>
          <h1 className="text-xl font-bold">{t("dealerFinance.admin.dueTitle")}</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {t("dealerFinance.admin.dueSubtitle")}
          </p>
        </div>
      </header>
      <p role="status" className="min-h-5 text-sm text-[var(--color-muted)]">
        {query.isFetching
          ? t("common.loading")
          : query.data
            ? t("dealerFinance.admin.results", {
                count: formatFinanceCount(query.data.totalCount, i18n.language),
              })
            : ""}
      </p>
      {query.isError ? (
        <FinanceErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data?.totalCount === 0 ? (
        <EmptyState
          title={t("dealerFinance.admin.empty")}
          description={t("dealerFinance.admin.emptyHint")}
        />
      ) : (
        <section
          aria-label={t("dealerFinance.admin.dueTitle")}
          tabIndex={0}
          className="min-w-0 overflow-x-auto focus-visible:outline-2"
          aria-busy={query.isFetching}
        >
          <DataTable
            columns={columns}
            rows={query.data?.items ?? []}
            getRowKey={(row) => String(row.dealerId)}
            isLoading={query.isPending}
            bodyRowClassName="h-auto [&>td]:py-3"
          />
        </section>
      )}
      {query.data && query.data.totalPages > 1 && (
        <TransactionPagination
          page={query.data.pageNumber}
          totalPages={query.data.totalPages}
          busy={query.isFetching}
          onPage={setPage}
        />
      )}
      {payoutFor && (
        <RecordPayoutDialog
          open
          dealerId={payoutFor.dealerId}
          dealerName={name(payoutFor)}
          onClose={() => {
            setPayoutFor(null);
            if (trigger.current?.isConnected) trigger.current.focus();
          }}
        />
      )}
    </div>
  );
}
