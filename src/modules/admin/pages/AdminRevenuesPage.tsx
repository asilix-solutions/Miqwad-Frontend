/**
 * Admin "الإيرادات" (Revenues, `/admin/revenues`). Read-only view of
 * `GET /api/Incomes`: overall totals and one total per income category. The
 * period and the category filter live in the URL.
 */
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, SearchX, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@shared/components/feedback/EmptyState";
import { AppError } from "@shared/types/api";
import { cn } from "@shared/lib/utils";
import { FinanceErrorPanel } from "@modules/dealer-finance/components/FinanceErrorPanel";
import { formatFinanceUtcDate } from "@modules/dealer-finance/lib/financeFormat";
import { RevenuesFilters } from "@modules/revenues/components/RevenuesFilters";
import { RevenuesList } from "@modules/revenues/components/RevenuesList";
import { RevenuesSummary } from "@modules/revenues/components/RevenuesSummary";
import { useIncomesQuery } from "@modules/revenues/hooks/useIncomesQuery";
import {
  hasRevenuesFilters,
  isPeriodUnconfirmed,
  isRevenuesPeriodValid,
  readRevenuesState,
  toIncomesParams,
  writeRevenuesState,
} from "@modules/revenues/lib/revenuesView";
import type { RevenuesViewState } from "@modules/revenues/types";

export function AdminRevenuesPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useMemo(() => readRevenuesState(searchParams), [searchParams]);
  const periodValid = isRevenuesPeriodValid(state);

  const query = useIncomesQuery(toIncomesParams(state), periodValid);
  const data = periodValid ? query.data : undefined;
  const loading = periodValid && query.isPending;
  const stale = query.isPlaceholderData;
  const forbidden = query.error instanceof AppError && query.error.status === 403;

  const update = useCallback(
    (change: Partial<RevenuesViewState>) =>
      setSearchParams((current) => writeRevenuesState(current, change)),
    [setSearchParams],
  );
  const clearFilters = () => update({ from: null, to: null, categories: [] });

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

      <RevenuesFilters state={state} onChange={update} onClear={clearFilters} />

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

          {data && data.rows.length === 0 ? (
            hasRevenuesFilters(state) ? (
              <EmptyState
                icon={<SearchX className="text-ink-500 h-6 w-6" aria-hidden />}
                title={t("superAdmin.revenues.empty.periodTitle")}
                description={t("superAdmin.revenues.empty.periodHint")}
                action={
                  <Button type="button" variant="outline" onClick={clearFilters}>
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
              <RevenuesList rows={data?.rows ?? []} loading={loading} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
