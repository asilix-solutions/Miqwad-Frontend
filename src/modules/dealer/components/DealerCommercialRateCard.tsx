/**
 * Read-only "Miqwad rate" card on the dealer's profile. The rate is owned by
 * Miqwad admins; the dealer only sees it. A missing rate is explained
 * because it is also why the dealer's products are not shown.
 */
import { useTranslation } from "react-i18next";
import { Percent } from "lucide-react";
import { ProviderCard, ProviderSkeleton, ProviderStatusPill } from "@shared/provider-ui";
import { useDealerCommercialRate } from "@modules/dealer-finance/hooks/useDealerCommercialRate";
import { formatFinancePercent } from "@modules/dealer-finance/lib/financeFormat";

export function DealerCommercialRateCard() {
  const { t, i18n } = useTranslation();
  const { status, rate, isFetching, refetch } = useDealerCommercialRate();

  return (
    <ProviderCard as="section" className="p-5" aria-busy={status === "loading" || isFetching}>
      <div className="flex items-center gap-2.5">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-brand-50)] text-[var(--color-brand-orange)]"
          aria-hidden
        >
          <Percent className="h-4 w-4" />
        </span>
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-[var(--color-ink-body)]">
          {t("dealer.commercialRate.title")}
        </h2>
        <div className="shrink-0">
          {status === "loading" && <ProviderSkeleton variant="block" width={64} height={28} />}
          {status === "set" && rate !== null && (
            <bdi className="text-2xl font-[var(--font-display)] font-bold text-[var(--color-ink-body)] tabular-nums">
              {formatFinancePercent(rate, i18n.language)}
            </bdi>
          )}
          {status === "missing" && (
            <ProviderStatusPill label={t("dealer.commercialRate.notSet")} tone="warning" />
          )}
        </div>
      </div>

      <div className="mt-3 space-y-1">
        <p className="text-xs text-[var(--color-muted)]">
          {t("dealer.commercialRate.description")}
        </p>
        {status === "set" && rate !== null && (
          <p className="text-xs text-[var(--color-muted)]">
            {t("dealerFinance.summary.currentRateHint")}
          </p>
        )}
        {status === "missing" && (
          <p className="text-xs font-medium text-[var(--color-ink-body)]">
            {t("dealer.commercialRate.notSetHint")}
          </p>
        )}
        {status === "error" && (
          <p className="text-xs text-[var(--color-muted)]" role="status">
            {t("dealer.commercialRate.error")}{" "}
            <button
              type="button"
              onClick={refetch}
              disabled={isFetching}
              className="font-medium text-[var(--color-brand-orange)] hover:underline disabled:opacity-60"
            >
              {t("common.retry")}
            </button>
          </p>
        )}
      </div>
    </ProviderCard>
  );
}
