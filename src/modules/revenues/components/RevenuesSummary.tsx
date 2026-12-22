import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Coins, Percent, Wallet } from "lucide-react";
import { ProviderStatCard } from "@shared/provider-ui";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import type { IncomesResult } from "../types";

interface RevenuesSummaryProps {
  result: IncomesResult | undefined;
  loading: boolean;
}

/** The server's totals for the chosen period: net profit, then the two figures behind it. */
export function RevenuesSummary({ result, loading }: RevenuesSummaryProps) {
  const { t } = useTranslation();
  const money = (value: number | undefined, className?: string): ReactNode =>
    value === undefined ? (
      ""
    ) : (
      <span className="block text-xl leading-tight sm:text-2xl xl:text-[1.75rem]">
        <FinanceMoney value={value} className={className} />
      </span>
    );

  return (
    <section
      aria-label={t("superAdmin.revenues.summary.label")}
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3"
    >
      <ProviderStatCard
        label={t("superAdmin.revenues.summary.netProfit")}
        value={money(result?.totalNetProfit, "text-[var(--color-brand-orange)]")}
        icon={<Wallet className="h-5 w-5" aria-hidden />}
        tone="brand"
        loading={loading}
        trend={t("superAdmin.revenues.summary.netProfitHint")}
        className="col-span-2 lg:col-span-1"
      />
      <ProviderStatCard
        label={t("superAdmin.revenues.summary.amount")}
        value={money(result?.totalAmount)}
        icon={<Coins className="h-5 w-5" aria-hidden />}
        tone="info"
        loading={loading}
      />
      <ProviderStatCard
        label={t("superAdmin.revenues.summary.discount")}
        value={money(result?.totalDiscount)}
        icon={<Percent className="h-5 w-5" aria-hidden />}
        tone="neutral"
        loading={loading}
      />
    </section>
  );
}
