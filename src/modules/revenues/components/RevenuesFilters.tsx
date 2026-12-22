import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProviderCard, ProviderInput, ProviderTabs } from "@shared/provider-ui";
import { FinanceChoiceChips } from "@modules/dealer-finance/components/FinanceChoiceChips";
import {
  INCOME_CATEGORIES,
  REVENUE_PERIODS,
  activePeriod,
  hasRevenuesFilters,
  incomeCategoryKey,
  isRevenuesPeriodValid,
  periodRange,
} from "../lib/revenuesView";
import type { RevenuePeriod, RevenuesViewState } from "../types";

interface RevenuesFiltersProps {
  state: RevenuesViewState;
  onChange: (change: Partial<RevenuesViewState>) => void;
  onClear: () => void;
}

/** Period and category in one card. Every choice applies at once; there is no submit step. */
export function RevenuesFilters({ state, onChange, onClear }: RevenuesFiltersProps) {
  const { t } = useTranslation();
  const uid = useId();
  // What was clicked: "custom" has no dates of its own yet, and two presets can
  // cover the same days (in January, this month and this year).
  const [picked, setPicked] = useState<RevenuePeriod | null>(null);
  const period = activePeriod(state, picked);
  const invalid = !isRevenuesPeriodValid(state);

  const pickPeriod = (next: RevenuePeriod) => {
    setPicked(next);
    // Custom starts from the dates already applied, so nothing jumps.
    if (next !== "custom") onChange(periodRange(next));
  };

  return (
    <ProviderCard
      role="search"
      aria-label={t("superAdmin.revenues.filters.label")}
      className="space-y-4 p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1.5">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <span className="text-sm font-medium text-[var(--color-ink-body)]">
            {t("superAdmin.revenues.period.label")}
          </span>
          {hasRevenuesFilters(state) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setPicked(null);
                onClear();
              }}
            >
              <X aria-hidden className="size-4" />
              {t("superAdmin.revenues.filters.clear")}
            </Button>
          )}
        </div>
        <nav aria-label={t("superAdmin.revenues.period.label")}>
          <ProviderTabs
            tabs={REVENUE_PERIODS.map((value) => ({
              value,
              label: t(`superAdmin.revenues.period.${value}`),
            }))}
            value={period}
            onChange={(next) => pickPeriod(next as RevenuePeriod)}
          />
        </nav>
      </div>

      {period === "custom" && (
        <div className="space-y-2">
          <div className="grid max-w-xl grid-cols-1 gap-3 sm:grid-cols-2">
            <ProviderInput
              id={`${uid}-from`}
              type="date"
              label={t("dealerFinance.filters.from")}
              value={state.from ?? ""}
              max={state.to ?? undefined}
              onChange={(event) => onChange({ from: event.target.value || null })}
            />
            <ProviderInput
              id={`${uid}-to`}
              type="date"
              label={t("dealerFinance.filters.to")}
              value={state.to ?? ""}
              min={state.from ?? undefined}
              onChange={(event) => onChange({ to: event.target.value || null })}
            />
          </div>
          {invalid && (
            <p role="alert" className="text-sm text-[var(--color-danger-500)]">
              {t("dealerFinance.filters.invalidRange")}
            </p>
          )}
        </div>
      )}

      <FinanceChoiceChips
        label={t("superAdmin.revenues.category.label")}
        allLabel={t("superAdmin.revenues.category.all")}
        options={INCOME_CATEGORIES.map((value) => ({
          value,
          label: t(`superAdmin.revenues.category.${incomeCategoryKey(value)}`),
        }))}
        value={state.categories}
        onChange={(categories) => onChange({ categories })}
      />
    </ProviderCard>
  );
}
