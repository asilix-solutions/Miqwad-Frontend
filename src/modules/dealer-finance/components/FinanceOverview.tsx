import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Equal, Minus, Package, TrendingUp } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ProviderCard,
  ProviderEmptyState,
  ProviderSelect,
  ProviderSkeleton,
} from "@shared/provider-ui";
import { ChartTooltip } from "@modules/admin/components/dashboard/ChartTooltip";
import {
  DEALER_TREND_GROUPING,
  type DealerTrendGrouping,
  type FinanceFilters,
  type FinanceScope,
} from "../types";
import {
  useDealerSummaryQuery,
  useDealerTopProductsQuery,
  useDealerTrendQuery,
} from "../hooks/useDealerFinanceQueries";
import {
  formatFinanceCount,
  formatFinanceMoneyText,
  formatFinancePercent,
} from "../lib/financeFormat";
import { fillTrendGaps } from "../lib/financePeriods";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceBreakdownRow } from "./FinanceBreakdownRow";

interface FinanceOverviewProps {
  scope: FinanceScope;
  filters: FinanceFilters;
  enabled: boolean;
}

function useTrendLabel(groupBy: DealerTrendGrouping) {
  const { i18n } = useTranslation();
  const locale = i18n.language.startsWith("ar") ? "ar-SA" : "en-US";
  const options: Intl.DateTimeFormatOptions =
    groupBy === DEALER_TREND_GROUPING.Month
      ? { month: "short", year: "numeric", timeZone: "UTC" }
      : { day: "numeric", month: "short", timeZone: "UTC" };
  const formatter = new Intl.DateTimeFormat(locale, options);
  return (iso: string) => {
    const withZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
    const date = new Date(withZone);
    return Number.isNaN(date.getTime()) ? iso : formatter.format(date);
  };
}

/** Period summary (waterfall), earnings trend and top products. */
export function FinanceOverview({ scope, filters, enabled }: FinanceOverviewProps) {
  const { t, i18n } = useTranslation();
  const groupById = useId();
  const [groupBy, setGroupBy] = useState<DealerTrendGrouping>(DEALER_TREND_GROUPING.Month);
  const summary = useDealerSummaryQuery(scope, filters, enabled);
  const trend = useDealerTrendQuery(scope, filters, groupBy, enabled);
  const top = useDealerTopProductsQuery(scope, filters, 5, enabled);
  const label = useTrendLabel(groupBy);
  const totals = summary.data?.totals;
  const series = fillTrendGaps(trend.data ?? [], groupBy).map((point) => ({
    ...point,
    label: label(point.periodStart),
  }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      {/* ── Period summary waterfall ─────────────────────────────────── */}
      <ProviderCard className="flex flex-col gap-2 lg:col-span-2" aria-busy={summary.isFetching}>
        <h2 className="text-sm font-semibold text-[var(--color-ink-body)]">
          {t("dealerFinance.summary.title")}
        </h2>
        {summary.isError ? (
          <FinanceErrorPanel error={summary.error} onRetry={() => void summary.refetch()} />
        ) : !totals ? (
          <div className="space-y-3 py-2">
            {Array.from({ length: 5 }).map((_, index) => (
              <ProviderSkeleton key={index} variant="line" width="85%" height={14} />
            ))}
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--color-divider)]">
              <FinanceBreakdownRow
                label={t("dealerFinance.summary.sales")}
                hint={
                  totals.completedOrders === null
                    ? t("dealerFinance.summary.ordersUnits", {
                        orders: formatFinanceCount(totals.orders, i18n.language),
                        units: formatFinanceCount(totals.units, i18n.language),
                      })
                    : t("dealerFinance.summary.ordersCompletedUnits", {
                        orders: formatFinanceCount(totals.orders, i18n.language),
                        completed: formatFinanceCount(totals.completedOrders, i18n.language),
                        units: formatFinanceCount(totals.units, i18n.language),
                      })
                }
                value={<FinanceMoney value={totals.sales} />}
              />
              <FinanceBreakdownRow
                label={
                  <>
                    <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("dealerFinance.summary.miqwadFee")}
                  </>
                }
                value={<FinanceMoney value={totals.miqwadFee} negative />}
                tone="danger"
              />
              <FinanceBreakdownRow
                emphasis
                label={
                  <>
                    <Equal className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("dealerFinance.summary.yourEarnings")}
                  </>
                }
                value={<FinanceMoney value={totals.yourEarnings} />}
                tone="success"
              />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] p-3 text-xs">
              {(
                [
                  ["pendingDelivery", totals.pendingDelivery],
                  ["earned", totals.earned],
                  ["paidOut", totals.paidOut],
                  ["balanceDue", totals.balanceDue],
                ] as const
              ).map(([key, amount]) => (
                <div key={key} className="flex flex-col gap-0.5">
                  <span className="text-[var(--color-muted)]">
                    {t(`dealerFinance.summary.${key}`)}
                  </span>
                  <FinanceMoney
                    value={amount}
                    className="text-sm font-semibold text-[var(--color-ink-body)]"
                  />
                </div>
              ))}
            </div>
            {summary.data?.currentCommercialRate !== null &&
              summary.data?.currentCommercialRate !== undefined && (
                <p className="text-xs text-[var(--color-muted)]">
                  {summary.data.currentCommercialRate > 0
                    ? t("dealerFinance.summary.currentRate", {
                        rate: formatFinancePercent(
                          summary.data.currentCommercialRate,
                          i18n.language,
                        ),
                      })
                    : t("dealerFinance.summary.noCurrentRate")}{" "}
                  {t("dealerFinance.summary.currentRateHint")}
                </p>
              )}
          </>
        )}
      </ProviderCard>

      {/* ── Earnings trend ───────────────────────────────────────────── */}
      <ProviderCard
        className="flex min-w-0 flex-col gap-3 lg:col-span-3"
        aria-busy={trend.isFetching}
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-[var(--color-ink-body)]">
            {t("dealerFinance.trend.title")}
          </h2>
          <div className="w-40">
            <ProviderSelect
              id={groupById}
              label={t("dealerFinance.trend.groupBy")}
              value={String(groupBy)}
              onValueChange={(next) => setGroupBy(Number(next) as DealerTrendGrouping)}
              options={[
                { value: String(DEALER_TREND_GROUPING.Day), label: t("dealerFinance.trend.day") },
                { value: String(DEALER_TREND_GROUPING.Week), label: t("dealerFinance.trend.week") },
                {
                  value: String(DEALER_TREND_GROUPING.Month),
                  label: t("dealerFinance.trend.month"),
                },
              ]}
            />
          </div>
        </div>
        {trend.isError ? (
          <FinanceErrorPanel error={trend.error} onRetry={() => void trend.refetch()} />
        ) : trend.isPending ? (
          <ProviderSkeleton variant="block" width="100%" height={260} />
        ) : series.length === 0 ? (
          <ProviderEmptyState
            icon={<TrendingUp className="h-8 w-8" aria-hidden />}
            title={t("dealerFinance.trend.empty")}
          />
        ) : (
          <div
            dir="ltr"
            role="img"
            aria-label={t("dealerFinance.trend.chartLabel")}
            className="h-[280px] w-full min-w-0"
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={series}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-divider)"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "var(--color-muted)" }}
                  dy={8}
                />
                <YAxis
                  tickFormatter={(value: number) => formatFinanceCount(value, i18n.language)}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "var(--color-muted)" }}
                  width={56}
                />
                <Tooltip
                  cursor={{ fill: "var(--color-surface-2)" }}
                  content={
                    <ChartTooltip
                      formatter={(value) => formatFinanceMoneyText(Number(value), i18n.language)}
                    />
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="earned"
                  name={t("dealerFinance.trend.earned")}
                  stackId="earnings"
                  fill="var(--color-brand-blue)"
                />
                <Bar
                  dataKey="pendingDelivery"
                  name={t("dealerFinance.trend.pendingDelivery")}
                  stackId="earnings"
                  fill="var(--color-brand-orange)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </ProviderCard>

      {/* ── Top products ─────────────────────────────────────────────── */}
      <ProviderCard className="flex flex-col gap-3 lg:col-span-5" aria-busy={top.isFetching}>
        <h2 className="text-sm font-semibold text-[var(--color-ink-body)]">
          {t("dealerFinance.topProducts.title")}
        </h2>
        {top.isError ? (
          <FinanceErrorPanel error={top.error} onRetry={() => void top.refetch()} />
        ) : top.isPending ? (
          <ProviderSkeleton variant="block" width="100%" height={120} />
        ) : (top.data ?? []).length === 0 ? (
          <ProviderEmptyState
            icon={<Package className="h-8 w-8" aria-hidden />}
            title={t("dealerFinance.topProducts.empty")}
          />
        ) : (
          <ol className="divide-y divide-[var(--color-divider)]">
            {(top.data ?? []).map((product, index) => (
              <li key={product.providerServiceId} className="flex items-center gap-3 py-2.5">
                <span
                  aria-hidden
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-brand-50)] text-xs font-bold text-[var(--color-brand-500)]"
                >
                  {formatFinanceCount(index + 1, i18n.language)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[var(--color-ink-body)]">
                    <bdi>
                      {product.productName ??
                        t("dealerFinance.topProducts.unnamed", { id: product.providerServiceId })}
                    </bdi>
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {t("dealerFinance.topProducts.units", {
                      count: formatFinanceCount(product.units, i18n.language),
                    })}
                    {" · "}
                    {t("dealerFinance.summary.sales")} <FinanceMoney value={product.sales} />
                  </p>
                </div>
                <FinanceMoney
                  value={product.yourEarnings}
                  className="text-sm font-semibold text-[var(--color-success-500)]"
                />
              </li>
            ))}
          </ol>
        )}
      </ProviderCard>
    </div>
  );
}
