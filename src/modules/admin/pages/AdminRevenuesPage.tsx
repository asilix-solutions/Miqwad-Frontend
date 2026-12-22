/**
 * Admin "الإيرادات" (Revenues, `/admin/revenues`). Read-only view of
 * `GET /api/Incomes`: the server's totals for a period and the rows behind
 * them. Period, page and page size live in the URL.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, SearchX, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@shared/components/feedback/EmptyState";
import { ProviderTabs } from "@shared/provider-ui";
import { AppError } from "@shared/types/api";
import { cn } from "@shared/lib/utils";
import { FinanceErrorPanel } from "@modules/dealer-finance/components/FinanceErrorPanel";
import { FinanceFiltersBar } from "@modules/dealer-finance/components/FinanceFiltersBar";
import { SuppliersPagination } from "@modules/dealer-finance/components/SuppliersPagination";
import { formatFinanceUtcDate } from "@modules/dealer-finance/lib/financeFormat";
import { RevenuesList } from "@modules/revenues/components/RevenuesList";
import { RevenuesSummary } from "@modules/revenues/components/RevenuesSummary";
import { useIncomesQuery } from "@modules/revenues/hooks/useIncomesQuery";
import {
  isPeriodUnconfirmed,
  isRevenuesPeriodValid,
  periodOf,
  periodRange,
  readRevenuesState,
  toIncomesParams,
  writeRevenuesState,
} from "@modules/revenues/lib/revenuesView";
import type { RevenuePeriod, RevenuesViewState } from "@modules/revenues/types";

const PERIODS: readonly RevenuePeriod[] = ["all", "thisMonth", "lastMonth", "custom"];

export function AdminRevenuesPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useMemo(() => readRevenuesState(searchParams), [searchParams]);
  // "Custom" is chosen before any date is; until then the URL still says another period.
  const [customOpen, setCustomOpen] = useState(false);
  const period = customOpen ? "custom" : periodOf(state);
  const periodValid = isRevenuesPeriodValid(state);

  const query = useIncomesQuery(toIncomesParams(state), periodValid);
  const data = periodValid ? query.data : undefined;
  const rows = data?.page.items ?? [];
  const loading = periodValid && query.isPending;
  const stale = query.isPlaceholderData;
  const forbidden = query.error instanceof AppError && query.error.status === 403;

  const update = useCallback(
    (change: Partial<RevenuesViewState>, options?: { replace?: boolean }) =>
      setSearchParams((current) => writeRevenuesState(current, change), options),
    [setSearchParams],
  );
  const pickPeriod = (next: RevenuePeriod) => {
    setCustomOpen(next === "custom");
    if (next !== "custom") update(periodRange(next));
  };

  // A shared link past the last page lands on the last page.
  useEffect(() => {
    if (!data || stale) return;
    const lastPage = Math.max(1, data.page.totalPages);
    if (state.page > lastPage) update({ page: lastPage }, { replace: true });
  }, [data, stale, state.page, update]);

  const day = (value: string) => formatFinanceUtcDate(value, i18n.language);
  const periodText =
    state.from && state.to
      ? t("superAdmin.revenues.period.range", { from: day(state.from), to: day(state.to) })
      : state.from
        ? t("superAdmin.revenues.period.since", { from: day(state.from) })
        : state.to
          ? t("superAdmin.revenues.period.until", { to: day(state.to) })
          : t("superAdmin.revenues.period.allTime");

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex items-start gap-3">
        <TrendingUp aria-hidden className="mt-1 size-6 shrink-0 text-[var(--color-brand-blue)]" />
        <div>
          <h1 className="text-xl font-bold">{t("superAdmin.revenues.title")}</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {t("superAdmin.revenues.subtitle")}
          </p>
        </div>
      </header>

      <nav aria-label={t("superAdmin.revenues.period.label")}>
        <ProviderTabs
          tabs={PERIODS.map((value) => ({
            value,
            label: t(`superAdmin.revenues.period.${value}`),
          }))}
          value={period}
          onChange={(next) => pickPeriod(next as RevenuePeriod)}
        />
      </nav>

      {period === "custom" && (
        <FinanceFiltersBar
          showStatus={false}
          value={{ from: state.from ?? undefined, to: state.to ?? undefined }}
          onChange={(next) => update({ from: next.from ?? null, to: next.to ?? null })}
          onReset={() => update(periodRange("all"))}
        />
      )}

      {!periodValid ? null : query.isError && !data ? (
        <FinanceErrorPanel
          error={query.error}
          onRetry={forbidden ? undefined : () => void query.refetch()}
        />
      ) : (
        <div
          aria-busy={query.isFetching}
          className={cn("space-y-5 transition-opacity", stale && "opacity-60")}
        >
          <div className="space-y-2">
            <RevenuesSummary result={data} loading={loading} />
            <p className="text-xs text-[var(--color-muted)]">{periodText}</p>
          </div>

          {data && !stale && isPeriodUnconfirmed(state, data) && (
            <p
              role="status"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-warning-500)]/40 bg-[var(--color-warning-50)] p-3 text-sm text-[var(--color-ink-body)]"
            >
              <AlertTriangle
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-[var(--color-warning-500)]"
              />
              {t("superAdmin.revenues.period.unconfirmed")}
            </p>
          )}

          {data && data.page.totalCount === 0 ? (
            state.from || state.to ? (
              <EmptyState
                icon={<SearchX className="text-ink-500 h-6 w-6" aria-hidden />}
                title={t("superAdmin.revenues.empty.periodTitle")}
                description={t("superAdmin.revenues.empty.periodHint")}
                action={
                  <Button type="button" variant="outline" onClick={() => pickPeriod("all")}>
                    {t("superAdmin.revenues.empty.showAll")}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<TrendingUp className="text-ink-500 h-6 w-6" aria-hidden />}
                title={t("superAdmin.revenues.empty.title")}
                description={t("superAdmin.revenues.empty.hint")}
              />
            )
          ) : (
            <section aria-label={t("superAdmin.revenues.caption")} className="space-y-4">
              <RevenuesList
                rows={rows}
                loading={loading}
                skeletonRows={Math.min(state.pageSize, 8)}
              />
              {data && (
                <SuppliersPagination
                  page={data.page.pageNumber}
                  pageSize={state.pageSize}
                  totalPages={data.page.totalPages}
                  totalCount={data.page.totalCount}
                  itemsOnPage={rows.length}
                  busy={query.isFetching}
                  onPage={(page) => {
                    update({ page });
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  onPageSize={(pageSize) => update({ pageSize })}
                />
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
