import { useTranslation } from "react-i18next";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatFinanceCount,
  formatFinanceMoneyText,
} from "@modules/dealer-finance/lib/financeFormat";
import { useMonthlyIncomesQuery } from "@modules/revenues/hooks/useIncomesQuery";
import { formatDate } from "@shared/lib/formatDate";
import { TREND_MONTHS } from "../../config/dashboard";
import { ChartTooltip } from "./ChartTooltip";
import { DashboardWidget, WidgetError } from "./DashboardWidget";

const AXIS = {
  axisLine: false,
  tickLine: false,
  tick: { fontSize: 12, fill: "var(--color-muted)" },
};

/** Miqwad's net profit per month, from the Revenues section. */
export function RevenueTrend({ className }: { className?: string }) {
  const { t, i18n } = useTranslation();
  const { points, isPending, refetch } = useMonthlyIncomesQuery(TREND_MONTHS);
  // A gap would read as a drop, so the chart needs every month.
  const complete = points.every((point) => point.value !== null);
  const month = (value: string, year = false) =>
    formatDate(`${value}-01T00:00:00`, i18n.language, {
      month: "short",
      timeZone: "UTC",
      ...(year && { year: "numeric" }),
    });

  return (
    <DashboardWidget
      title={t("superAdmin.dashboard.charts.revenue")}
      hint={t("superAdmin.dashboard.charts.revenueHint")}
      to="/admin/revenues"
      className={className}
    >
      {isPending ? (
        <div
          aria-hidden
          className="h-[260px] animate-pulse rounded bg-[var(--color-surface-2)] motion-reduce:animate-none"
        />
      ) : !complete ? (
        <WidgetError onRetry={refetch} />
      ) : (
        <>
          <div dir="ltr" aria-hidden className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={points} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <defs>
                  <linearGradient id="revenueOrangeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-brand-orange)" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="var(--color-brand-orange)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-divider)"
                  vertical={false}
                />
                <XAxis
                  {...AXIS}
                  dataKey="month"
                  tickFormatter={(value: string) => month(value)}
                  padding={{ left: 16, right: 16 }}
                  dy={8}
                />
                <YAxis
                  {...AXIS}
                  width={64}
                  tickFormatter={(value: number) => formatFinanceCount(value, i18n.language)}
                />
                <Tooltip
                  labelFormatter={(value) => month(String(value), true)}
                  content={
                    <ChartTooltip
                      formatter={(value) => formatFinanceMoneyText(Number(value), i18n.language)}
                    />
                  }
                />
                <Area
                  dataKey="value"
                  name={t("superAdmin.revenues.summary.netProfit")}
                  type="linear"
                  stroke="var(--color-brand-orange)"
                  strokeWidth={2}
                  fill="url(#revenueOrangeGradient)"
                  dot={{ r: 3, fill: "var(--color-brand-orange)" }}
                  activeDot={{ r: 5, fill: "var(--color-brand-orange)" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <ul className="sr-only">
            {points.map((point) => (
              <li key={point.month}>
                {month(point.month, true)}:{" "}
                {formatFinanceMoneyText(point.value ?? 0, i18n.language)}
              </li>
            ))}
          </ul>
        </>
      )}
    </DashboardWidget>
  );
}
