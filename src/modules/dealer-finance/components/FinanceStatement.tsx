import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Equal, FileDown, Minus, Plus, Printer } from "lucide-react";
import { ProviderCard, ProviderInput, ProviderSkeleton } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import type { FinanceScope } from "../types";
import { dealerFinanceApi } from "../api/dealerFinanceApi";
import { useDealerStatementQuery } from "../hooks/useDealerFinanceQueries";
import {
  formatFinanceCount,
  formatFinanceDate,
  formatFinanceMoneyText,
  formatFinanceUtcDate,
} from "../lib/financeFormat";
import {
  currentUtcMonth,
  parseMonthInput,
  statementLastDay,
  toMonthInput,
} from "../lib/financePeriods";
import { financeErrorKey, financeServerMessages } from "../lib/financeErrors";
import { downloadBlob } from "../lib/downloadBlob";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceBreakdownRow } from "./FinanceBreakdownRow";

interface StatementColumn<T> {
  header: string;
  align?: "start" | "center" | "end";
  render: (row: T) => ReactNode;
}

/** One signed section of the statement: a total row plus its line table. */
function StatementSection<T>({
  sign,
  label,
  total,
  rows,
  getKey,
  columns,
}: {
  sign: "plus" | "minus";
  label: string;
  total: number;
  rows: T[];
  getKey: (row: T) => string;
  columns: StatementColumn<T>[];
}) {
  const Icon = sign === "plus" ? Plus : Minus;
  const align = (value: StatementColumn<T>["align"]) =>
    value === "end" ? "text-end" : value === "center" ? "text-center" : "text-start";
  return (
    <div className="space-y-2">
      <FinanceBreakdownRow
        label={
          <>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {label}
          </>
        }
        value={<FinanceMoney value={total} negative={sign === "minus"} />}
        tone={sign === "plus" ? "success" : "danger"}
      />
      <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-divider)]">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead className="bg-[var(--color-surface-2)] text-xs text-[var(--color-muted)]">
            <tr>
              {columns.map((column) => (
                <th key={column.header} className={`px-3 py-2 font-medium ${align(column.align)}`}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={getKey(row)} className="border-t border-[var(--color-divider)]">
                {columns.map((column) => (
                  <td key={column.header} className={`px-3 py-2 ${align(column.align)}`}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Monthly statement (guide §3.8): opening → + earnings → − earnings reversed →
 * − payouts → + payouts voided → = closing. Sections with no lines are hidden.
 * `periodEnd` is exclusive, so the last day shown is `periodEnd − 1 day`.
 */
export function FinanceStatement({ scope }: { scope: FinanceScope }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const monthId = useId();
  const [monthInput, setMonthInput] = useState(() => toMonthInput(currentUtcMonth()));
  const [downloading, setDownloading] = useState(false);
  const period = parseMonthInput(monthInput);
  const query = useDealerStatementQuery(scope, period);
  const statement = query.data;
  const utcDate = (iso: string) => formatFinanceUtcDate(iso, i18n.language);
  const date = (iso: string) => formatFinanceDate(iso, i18n.language);
  const noReference = t("dealerFinance.payouts.noReference");
  const unnamed = t("dealerFinance.sales.unnamedProduct");

  const downloadPdf = async () => {
    if (!period || !statement) return;
    setDownloading(true);
    try {
      const { blob, fileName } = await dealerFinanceApi.statementPdf(scope, period);
      downloadBlob(blob, fileName ?? `statement-${statement.dealerId}-${toMonthInput(period)}.pdf`);
    } catch (error) {
      const messages = financeServerMessages(error);
      toast.error(messages[0] ?? t(financeErrorKey(error)));
    } finally {
      setDownloading(false);
    }
  };

  const hasLines =
    statement !== undefined &&
    statement.earnings.length +
      statement.reversals.length +
      statement.payouts.length +
      statement.voidedPayouts.length >
      0;

  return (
    <section className="space-y-4" aria-label={t("dealerFinance.statement.title")}>
      <ProviderCard className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div className="w-56">
          <ProviderInput
            id={monthId}
            type="month"
            label={t("dealerFinance.statement.month")}
            value={monthInput}
            min="2000-01"
            max={toMonthInput(currentUtcMonth())}
            onChange={(event) => setMonthInput(event.target.value)}
            hint={t("dealerFinance.statement.utcNote")}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!statement}
            onClick={() => window.print()}
          >
            <Printer aria-hidden className="size-4" />
            {t("dealerFinance.statement.print")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!statement || downloading}
            onClick={() => void downloadPdf()}
          >
            <FileDown aria-hidden className="size-4" />
            {downloading
              ? t("dealerFinance.statement.downloadingPdf")
              : t("dealerFinance.statement.downloadPdf")}
          </Button>
        </div>
      </ProviderCard>

      {query.isError ? (
        <FinanceErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : !period ? null : !statement ? (
        <ProviderCard className="space-y-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <ProviderSkeleton key={index} variant="line" width="90%" height={14} />
          ))}
        </ProviderCard>
      ) : (
        <ProviderCard className="space-y-5" aria-busy={query.isFetching}>
          <div>
            <h2 className="text-base font-semibold text-[var(--color-ink-body)]">
              {t("dealerFinance.statement.title")}
            </h2>
            <p className="text-sm text-[var(--color-muted)]">
              {t("dealerFinance.statement.period", {
                from: utcDate(statement.periodStart),
                to: utcDate(statementLastDay(statement.periodEnd)),
              })}
            </p>
          </div>

          <FinanceBreakdownRow
            emphasis
            label={t("dealerFinance.statement.openingBalance")}
            value={<FinanceMoney value={statement.openingBalance} />}
          />

          {!hasLines && (
            <p className="text-sm text-[var(--color-muted)]">
              {t("dealerFinance.statement.noActivity")}
            </p>
          )}

          {statement.earnings.length > 0 && (
            <StatementSection
              sign="plus"
              label={t("dealerFinance.statement.earnings")}
              total={statement.totalEarnings}
              rows={statement.earnings}
              getKey={(line) => `${line.orderItemId}-${line.receivedAt}`}
              columns={[
                {
                  header: t("dealerFinance.statement.receivedAt"),
                  render: (line) => date(line.receivedAt),
                },
                {
                  header: t("dealerFinance.sales.order"),
                  render: (line) => <bdi>{line.orderNumber ?? "—"}</bdi>,
                },
                {
                  header: t("dealerFinance.sales.product"),
                  render: (line) => <bdi>{line.productName ?? unnamed}</bdi>,
                },
                {
                  header: t("dealerFinance.sales.quantity"),
                  align: "center",
                  render: (line) => formatFinanceCount(line.quantity, i18n.language),
                },
                {
                  header: t("dealerFinance.sales.saleAmount"),
                  align: "end",
                  render: (line) => <FinanceMoney value={line.saleAmount} />,
                },
                {
                  header: t("dealerFinance.sales.miqwadFee"),
                  align: "end",
                  render: (line) => (
                    <FinanceMoney value={line.miqwadFee} className="text-[var(--color-muted)]" />
                  ),
                },
                {
                  header: t("dealerFinance.sales.yourEarning"),
                  align: "end",
                  render: (line) => (
                    <FinanceMoney value={line.yourEarning} className="font-semibold" />
                  ),
                },
              ]}
            />
          )}

          {statement.reversals.length > 0 && (
            <StatementSection
              sign="minus"
              label={t("dealerFinance.statement.reversals")}
              total={statement.totalReversals}
              rows={statement.reversals}
              getKey={(line) => `${line.orderItemId}-${line.reversedAt}`}
              columns={[
                {
                  header: t("dealerFinance.statement.reversedAt"),
                  render: (line) => date(line.reversedAt),
                },
                {
                  header: t("dealerFinance.sales.order"),
                  render: (line) => <bdi>{line.orderNumber ?? "—"}</bdi>,
                },
                {
                  header: t("dealerFinance.sales.product"),
                  render: (line) => <bdi>{line.productName ?? unnamed}</bdi>,
                },
                {
                  header: t("dealerFinance.statement.reason"),
                  render: (line) => (
                    <bdi className="text-xs text-[var(--color-muted)]">{line.reason ?? "—"}</bdi>
                  ),
                },
                {
                  header: t("dealerFinance.payouts.amount"),
                  align: "end",
                  render: (line) => <FinanceMoney value={line.amount} />,
                },
              ]}
            />
          )}

          {statement.payouts.length > 0 && (
            <StatementSection
              sign="minus"
              label={t("dealerFinance.statement.payouts")}
              total={statement.totalPayouts}
              rows={statement.payouts}
              getKey={(payout) => String(payout.payoutId)}
              columns={[
                {
                  header: t("dealerFinance.payouts.paidAt"),
                  render: (payout) => date(payout.paidAt),
                },
                {
                  header: t("dealerFinance.payouts.reference"),
                  render: (payout) => <bdi>{payout.reference ?? noReference}</bdi>,
                },
                {
                  header: t("dealerFinance.payouts.amount"),
                  align: "end",
                  render: (payout) => <FinanceMoney value={payout.amount} />,
                },
              ]}
            />
          )}

          {statement.voidedPayouts.length > 0 && (
            <StatementSection
              sign="plus"
              label={t("dealerFinance.statement.voidedPayouts")}
              total={statement.totalVoidedPayouts}
              rows={statement.voidedPayouts}
              getKey={(payout) => String(payout.payoutId)}
              columns={[
                {
                  header: t("dealerFinance.statement.voidedAt"),
                  render: (payout) => date(payout.voidedAt),
                },
                {
                  header: t("dealerFinance.payouts.reference"),
                  render: (payout) => <bdi>{payout.reference ?? noReference}</bdi>,
                },
                {
                  header: t("dealerFinance.statement.originalPaidAt"),
                  render: (payout) => date(payout.paidAt),
                },
                {
                  header: t("dealerFinance.statement.reason"),
                  render: (payout) => (
                    <bdi className="text-xs text-[var(--color-muted)]">{payout.reason ?? "—"}</bdi>
                  ),
                },
                {
                  header: t("dealerFinance.payouts.amount"),
                  align: "end",
                  render: (payout) => <FinanceMoney value={payout.amount} />,
                },
              ]}
            />
          )}

          <div className="border-t-2 border-[var(--color-divider)]">
            <FinanceBreakdownRow
              emphasis
              label={
                <>
                  <Equal className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {t("dealerFinance.statement.closingBalance")}
                </>
              }
              value={<FinanceMoney value={statement.closingBalance} className="text-base" />}
            />
          </div>

          <p className="rounded-[var(--radius-md)] bg-[var(--color-warning-50)] p-3 text-sm text-[var(--color-ink-body)]">
            {t("dealerFinance.statement.pendingNote", {
              amount: formatFinanceMoneyText(statement.pendingDeliveryAtMonthEnd, i18n.language),
            })}
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            {t("dealerFinance.statement.pastMonthNote")} {t("dealerFinance.preVatNote")}
          </p>
        </ProviderCard>
      )}
    </section>
  );
}
