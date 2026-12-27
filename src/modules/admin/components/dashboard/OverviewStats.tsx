import { useTranslation } from "react-i18next";
import { Store, UserRound, Users, Wallet } from "lucide-react";
import { Can } from "@shared/auth/Can";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import { formatFinanceCount } from "@modules/dealer-finance/lib/financeFormat";
import { useMonthlyIncomesQuery } from "@modules/revenues/hooks/useIncomesQuery";
import { ROLE_CUSTOMER, TREND_MONTHS } from "../../config/dashboard";
import { useDashboardStatsQuery } from "../../hooks/useAdminQueries";
import { StatCard } from "./StatCard";

/** Headline figures; each card opens the section it is read from. */
export function OverviewStats() {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t("superAdmin.dashboard.overview")}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <Can permission="users.view">
        <UserStats />
      </Can>
      <Can permission="subscriptions.view">
        <MonthRevenue />
      </Can>
    </section>
  );
}

function UserStats() {
  const { t, i18n } = useTranslation();
  const { data, isPending, isError, refetch } = useDashboardStatsQuery();
  const count = (value: number) => formatFinanceCount(value, i18n.language);
  const inactive = (value: number | undefined) =>
    value === undefined
      ? undefined
      : t("superAdmin.dashboard.inactiveCount", { formatted: count(value) });
  const state = { isLoading: isPending, isError: isError && !data, onRetry: () => void refetch() };

  return (
    <>
      <StatCard
        {...state}
        title={t("superAdmin.dashboard.totalUsers")}
        value={data && count(data.totalUsers)}
        hint={inactive(data?.inactiveUsers)}
        icon={Users}
        tone="info"
        to="/admin/users"
      />
      <StatCard
        {...state}
        title={t("superAdmin.dashboard.customers")}
        value={data && count(data.totalCustomers)}
        hint={inactive(data?.inactiveCustomers)}
        icon={UserRound}
        to={`/admin/users?role=${ROLE_CUSTOMER}`}
      />
      <StatCard
        {...state}
        title={t("superAdmin.dashboard.providers")}
        value={data && count(data.totalProviders)}
        hint={inactive(data?.inactiveProviders)}
        icon={Store}
        tone="success"
        to="/admin/users"
      />
    </>
  );
}

function MonthRevenue() {
  const { t } = useTranslation();
  const { current, isCurrentPending, refetch } = useMonthlyIncomesQuery(TREND_MONTHS);
  return (
    <StatCard
      title={t("superAdmin.dashboard.monthlyRevenue")}
      value={current.value !== null && <FinanceMoney value={current.value} />}
      hint={t("superAdmin.dashboard.monthlyRevenueHint")}
      icon={Wallet}
      tone="brand"
      isLoading={isCurrentPending}
      isError={current.value === null}
      onRetry={refetch}
      to={`/admin/revenues?from=${current.from}&to=${current.to}`}
    />
  );
}
