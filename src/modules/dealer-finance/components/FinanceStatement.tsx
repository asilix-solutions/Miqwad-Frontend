import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Equal, Minus, Plus, Printer } from "lucide-react";
import { ProviderCard, ProviderInput, ProviderSkeleton } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import type { FinanceScope } from "../types";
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
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceBreakdownRow } from "./FinanceBreakdownRow";

/**
 * Monthly statement: opening → + earnings → − payouts → = closing (guide §3.8).
 * `periodEnd` is exclusive, so the last day shown is `periodEnd − 1 day`.
 */
export function FinanceStatement({ scope }: { scope: FinanceScope }) {
  const { t, i18n } = useTranslation();
  const monthId = useId();
  const [monthInput, setMonthInput] = useState(() => toMonthInput(currentUtcMonth()));
  const period = parseMonthInput(monthInput);
  const query = useDealerStatementQuery(scope, period);
  const statement = query.data;
  const utcDate = (iso: string) => formatFinanceUtcDate(iso, i18n.language);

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

          {/* + Earnings */}
          <div className="space-y-2">
            <FinanceBreakdownRow
              label={
                <>
                  <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {t("dealerFinance.statement.earnings")}
                </>
              }
              value={<FinanceMoney value={statement.totalEarnings} />}
              tone="success"
            />
            {statement.earnings.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)]">
                {t("dealerFinance.statement.noEarnings")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-divider)]">
                <table className="w-full min-w-[36rem] border-collapse text-sm">
                  <thead className="bg-[var(--color-surface-2)] text-xs text-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2 text-start font-medium">
                        {t("dealerFinance.statement.receivedAt")}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">
                        {t("dealerFinance.sales.order")}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">
                        {t("dealerFinance.sales.product")}
                      </th>
                      <th className="px-3 py-2 text-center font-medium">
                        {t("dealerFinance.sales.quantity")}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">
                        {t("dealerFinance.sales.saleAmount")}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">
                        {t("dealerFinance.sales.miqwadFee")}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">
                        {t("dealerFinance.sales.yourEarning")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {statement.earnings.map((line) => (
                      <tr key={line.orderItemId} className="border-t border-[var(--color-divider)]">
                        <td className="px-3 py-2">
                          {formatFinanceDate(line.receivedAt, i18n.language)}
                        </td>
                        <td className="px-3 py-2">
                          <bdi>{line.orderNumber ?? "—"}</bdi>
                        </td>
                        <td className="px-3 py-2">
                          <bdi>{line.productName ?? t("dealerFinance.sales.unnamedProduct")}</bdi>
                        </td>
                        <td className="px-3 py-2 text-center">
                          {formatFinanceCount(line.quantity, i18n.language)}
                        </td>
                        <td className="px-3 py-2 text-end">
                          <FinanceMoney value={line.saleAmount} />
                        </td>
                        <td className="px-3 py-2 text-end text-[var(--color-muted)]">
                          <FinanceMoney value={line.miqwadFee} />
                        </td>
                        <td className="px-3 py-2 text-end font-semibold">
                          <FinanceMoney value={line.yourEarning} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* − Payouts */}
          <div className="space-y-2">
            <FinanceBreakdownRow
              label={
                <>
                  <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {t("dealerFinance.statement.payouts")}
                </>
              }
              value={<FinanceMoney value={statement.totalPayouts} negative />}
              tone="danger"
            />
            {statement.payouts.length === 0 ? (
              <p className="text-xs text-[var(--color-muted)]">
                {t("dealerFinance.statement.noPayouts")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-divider)]">
                <table className="w-full min-w-[24rem] border-collapse text-sm">
                  <thead className="bg-[var(--color-surface-2)] text-xs text-[var(--color-muted)]">
                    <tr>
                      <th className="px-3 py-2 text-start font-medium">
                        {t("dealerFinance.payouts.paidAt")}
                      </th>
                      <th className="px-3 py-2 text-start font-medium">
                        {t("dealerFinance.payouts.reference")}
                      </th>
                      <th className="px-3 py-2 text-end font-medium">
                        {t("dealerFinance.payouts.amount")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {statement.payouts.map((payout) => (
                      <tr key={payout.payoutId} className="border-t border-[var(--color-divider)]">
                        <td className="px-3 py-2">
                          {formatFinanceDate(payout.paidAt, i18n.language)}
                        </td>
                        <td className="px-3 py-2">
                          <bdi>{payout.reference ?? t("dealerFinance.payouts.noReference")}</bdi>
                        </td>
                        <td className="px-3 py-2 text-end">
                          <FinanceMoney value={payout.amount} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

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
          <p className="text-xs text-[var(--color-muted)]">{t("dealerFinance.preVatNote")}</p>
        </ProviderCard>
      )}
    </section>
  );
}
