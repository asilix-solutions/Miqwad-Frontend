import { useTranslation } from "react-i18next";
import { Clock, HandCoins, Wallet } from "lucide-react";
import { ProviderStatCard } from "@shared/provider-ui";
import type { FinanceScope } from "../types";
import { useDealerBalanceQuery } from "../hooks/useDealerFinanceQueries";
import { formatFinanceDate, formatFinanceMoneyText } from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";

/** Headline all-time cards: balance due, pending delivery, paid to you (guide §3.1). */
export function FinanceBalanceCards({ scope }: { scope: FinanceScope }) {
  const { t, i18n } = useTranslation();
  const query = useDealerBalanceQuery(scope);
  if (query.isError)
    return <FinanceErrorPanel error={query.error} onRetry={() => void query.refetch()} />;
  const balance = query.data;
  const loading = query.isPending;
  // A paid sale reversed later can leave the dealer owing Miqwad (guide §3.1).
  const owedToMiqwad = balance !== undefined && balance.balanceDue < 0;
  return (
    <section aria-label={t("dealerFinance.balance.balanceDue")} className="space-y-2">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <ProviderStatCard
          label={
            owedToMiqwad
              ? t("dealerFinance.balance.owedToMiqwad")
              : scope.kind === "admin"
                ? t("dealerFinance.balance.payableNow")
                : t("dealerFinance.balance.balanceDue")
          }
          value={
            balance ? (
              <FinanceMoney
                value={Math.abs(balance.balanceDue)}
                className={owedToMiqwad ? "text-[var(--color-danger-600)]" : undefined}
              />
            ) : (
              ""
            )
          }
          icon={<Wallet className="h-5 w-5" aria-hidden />}
          tone={owedToMiqwad ? "danger" : balance && balance.balanceDue > 0 ? "brand" : "neutral"}
          loading={loading}
          trend={
            balance
              ? owedToMiqwad
                ? t("dealerFinance.balance.owedHint")
                : balance.oldestUnpaidSince
                  ? t("dealerFinance.balance.unpaidSince", {
                      date: formatFinanceDate(balance.oldestUnpaidSince, i18n.language),
                    })
                  : t("dealerFinance.balance.nothingUnpaid")
              : undefined
          }
        />
        <ProviderStatCard
          label={t("dealerFinance.balance.pendingDelivery")}
          value={balance ? <FinanceMoney value={balance.pendingDelivery} /> : ""}
          icon={<Clock className="h-5 w-5" aria-hidden />}
          tone="warning"
          loading={loading}
          trend={t("dealerFinance.balance.pendingHint")}
        />
        <ProviderStatCard
          label={t("dealerFinance.balance.paidOut")}
          value={balance ? <FinanceMoney value={balance.totalPaidOut} /> : ""}
          icon={<HandCoins className="h-5 w-5" aria-hidden />}
          tone="success"
          loading={loading}
          trend={
            balance
              ? balance.lastPayoutAt && balance.lastPayoutAmount !== null
                ? t("dealerFinance.balance.lastPayout", {
                    amount: formatFinanceMoneyText(balance.lastPayoutAmount, i18n.language),
                    date: formatFinanceDate(balance.lastPayoutAt, i18n.language),
                  })
                : t("dealerFinance.balance.noPayoutYet")
              : undefined
          }
        />
      </div>
      <p className="text-xs text-[var(--color-muted)]">
        {t("dealerFinance.balance.allTime")} {t("dealerFinance.preVatNote")}
      </p>
    </section>
  );
}
