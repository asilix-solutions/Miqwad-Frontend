import { useTranslation } from "react-i18next";
import type { PayoutAllocation } from "../types";
import { formatFinanceAmount, formatFinanceDate } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";

/** Sales a payout paid; a partial payment reads "20.00 of 50.00". */
export function FinanceAllocationsTable({ allocations }: { allocations: PayoutAllocation[] }) {
  const { t, i18n } = useTranslation();
  if (allocations.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-divider)]">
      <table className="w-full min-w-[32rem] border-collapse text-sm">
        <thead className="bg-[var(--color-surface-2)] text-xs text-[var(--color-muted)]">
          <tr>
            <th className="px-3 py-2 text-start font-medium">
              {t("dealerFinance.payouts.allocationOrder")}
            </th>
            <th className="px-3 py-2 text-start font-medium">
              {t("dealerFinance.payouts.allocationProduct")}
            </th>
            <th className="px-3 py-2 text-start font-medium">
              {t("dealerFinance.payouts.allocationReceived")}
            </th>
            <th className="px-3 py-2 text-end font-medium">
              {t("dealerFinance.payouts.allocationPaid")}
            </th>
          </tr>
        </thead>
        <tbody>
          {allocations.map((allocation) => {
            const partial = allocation.amount < allocation.lineEarning;
            return (
              <tr key={allocation.orderItemId} className="border-t border-[var(--color-divider)]">
                <td className="px-3 py-2">
                  <bdi>
                    {allocation.orderNumber ??
                      t("dealerFinance.sales.noOrderNumber", { id: allocation.orderId })}
                  </bdi>
                </td>
                <td className="px-3 py-2">
                  <bdi>{allocation.productName ?? t("dealerFinance.sales.unnamedProduct")}</bdi>
                </td>
                <td className="px-3 py-2">
                  {formatFinanceDate(allocation.receivedAt, i18n.language)}
                </td>
                <td className="px-3 py-2 text-end">
                  {partial ? (
                    <span className="tabular-nums">
                      {t("dealerFinance.payouts.partOf", {
                        paid: formatFinanceAmount(allocation.amount, i18n.language),
                        total: formatFinanceAmount(allocation.lineEarning, i18n.language),
                      })}
                    </span>
                  ) : (
                    <FinanceMoney value={allocation.amount} />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
