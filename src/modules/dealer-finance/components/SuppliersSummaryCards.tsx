import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { HandCoins, Receipt, ShoppingCart, Wallet } from "lucide-react";
import { ProviderStatCard } from "@shared/provider-ui";
import { AppError } from "@shared/types/api";
import { cn } from "@shared/lib/utils";
import { useSuppliersSummaryQuery } from "../hooks/useSuppliersQueries";
import { formatFinanceCount, formatFinanceUtcDate } from "../lib/financeFormat";
import { inclusiveEnd } from "../lib/supplierList";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";

/** Card values shrink on narrow 2-column grids so long amounts never overflow. */
function CardValue({ children }: { children: ReactNode }) {
  return (
    <span className="block text-xl leading-tight sm:text-2xl xl:text-[1.75rem]">{children}</span>
  );
}

/**
 * The four headline figures from `GET /suppliers/summary`. Loads on its own:
 * a failure here never blocks the list below.
 */
export function SuppliersSummaryCards() {
  const { t, i18n } = useTranslation();
  const query = useSuppliersSummaryQuery();

  if (query.isError) {
    const forbidden = query.error instanceof AppError && query.error.status === 403;
    return (
      <FinanceErrorPanel
        error={query.error}
        onRetry={forbidden ? undefined : () => void query.refetch()}
      />
    );
  }

  const summary = query.data;
  const loading = query.isPending;
  const monthTo = summary ? inclusiveEnd(summary.monthEnd) : null;
  const period =
    summary && monthTo
      ? t("dealerFinance.suppliers.summary.period", {
          from: formatFinanceUtcDate(summary.monthStart, i18n.language),
          to: formatFinanceUtcDate(monthTo, i18n.language),
        })
      : null;

  return (
    <section aria-label={t("dealerFinance.suppliers.summary.label")} className="space-y-2">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <ProviderStatCard
          label={t("dealerFinance.suppliers.summary.outstanding")}
          value={
            summary ? (
              <CardValue>
                <FinanceMoney
                  value={summary.totalOutstandingPayables}
                  currency={summary.currency}
                  className="text-[var(--color-brand-orange)]"
                />
              </CardValue>
            ) : (
              ""
            )
          }
          icon={<Wallet className="h-5 w-5" aria-hidden />}
          tone="brand"
          loading={loading}
          trend={t("dealerFinance.suppliers.summary.outstandingHint")}
          className={cn(
            !loading &&
              "bg-[var(--color-brand-50)] ring-1 ring-[color-mix(in_srgb,var(--color-brand-500)_35%,transparent)]",
          )}
        />
        <ProviderStatCard
          label={t("dealerFinance.suppliers.summary.purchasesThisMonth")}
          value={
            summary ? (
              <CardValue>
                <FinanceMoney value={summary.purchasesThisMonth} currency={summary.currency} />
              </CardValue>
            ) : (
              ""
            )
          }
          icon={<ShoppingCart className="h-5 w-5" aria-hidden />}
          tone="info"
          loading={loading}
          trend={t("dealerFinance.suppliers.summary.netOfReversals")}
        />
        <ProviderStatCard
          label={t("dealerFinance.suppliers.summary.paymentsThisMonth")}
          value={
            summary ? (
              <CardValue>
                <FinanceMoney value={summary.paymentsThisMonth} currency={summary.currency} />
              </CardValue>
            ) : (
              ""
            )
          }
          icon={<HandCoins className="h-5 w-5" aria-hidden />}
          tone="success"
          loading={loading}
          trend={t("dealerFinance.suppliers.summary.netOfVoids")}
        />
        <ProviderStatCard
          label={t("dealerFinance.suppliers.summary.unpaidSales")}
          value={
            summary ? (
              <CardValue>
                <bdi className="tabular-nums">
                  {formatFinanceCount(summary.unpaidSales, i18n.language)}
                </bdi>
              </CardValue>
            ) : (
              ""
            )
          }
          icon={<Receipt className="h-5 w-5" aria-hidden />}
          tone={summary && summary.unpaidSales > 0 ? "warning" : "neutral"}
          loading={loading}
          trend={t("dealerFinance.suppliers.summary.unpaidSalesHint")}
        />
      </div>
      {period && <p className="text-xs text-[var(--color-muted)]">{period}</p>}
    </section>
  );
}
