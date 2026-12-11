import { useId } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import { ProviderCard, ProviderInput } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { DEALER_SALE_STATUS, type DealerSaleStatus, type FinanceFilters } from "../types";
import { isDateRangeValid } from "../lib/financePeriods";
import { FinanceChoiceChips } from "./FinanceChoiceChips";

interface FinanceFiltersBarProps {
  value: FinanceFilters;
  onChange: (next: FinanceFilters) => void;
  onReset: () => void;
  /** Payouts filter only by paid date. */
  showStatus?: boolean;
  disabled?: boolean;
}

/** Inclusive `YYYY-MM-DD` date range (+ any number of sale statuses) shared by finance views. */
export function FinanceFiltersBar({
  value,
  onChange,
  onReset,
  showStatus = true,
  disabled,
}: FinanceFiltersBarProps) {
  const { t } = useTranslation();
  const uid = useId();
  const rangeInvalid = !isDateRangeValid(value.from, value.to);
  const statusOptions: { value: DealerSaleStatus; label: string }[] = [
    { value: DEALER_SALE_STATUS.PendingDelivery, label: t("dealerFinance.status.pendingDelivery") },
    { value: DEALER_SALE_STATUS.Earned, label: t("dealerFinance.status.earned") },
    { value: DEALER_SALE_STATUS.PaidOut, label: t("dealerFinance.status.paidOut") },
  ];
  return (
    <ProviderCard className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[10rem] flex-1">
          <ProviderInput
            id={`${uid}-from`}
            type="date"
            label={t("dealerFinance.filters.from")}
            value={value.from ?? ""}
            max={value.to || undefined}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, from: event.target.value || undefined })}
          />
        </div>
        <div className="min-w-[10rem] flex-1">
          <ProviderInput
            id={`${uid}-to`}
            type="date"
            label={t("dealerFinance.filters.to")}
            value={value.to ?? ""}
            min={value.from || undefined}
            disabled={disabled}
            onChange={(event) => onChange({ ...value, to: event.target.value || undefined })}
          />
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onReset} disabled={disabled}>
          <RotateCcw aria-hidden className="size-4" />
          {t("dealerFinance.filters.reset")}
        </Button>
      </div>
      {showStatus && (
        <FinanceChoiceChips
          label={t("dealerFinance.filters.status")}
          allLabel={t("dealerFinance.filters.allStatuses")}
          options={statusOptions}
          value={value.statuses ?? []}
          disabled={disabled}
          onChange={(statuses) =>
            onChange({ ...value, statuses: statuses.length ? statuses : undefined })
          }
        />
      )}
      {rangeInvalid && (
        <p role="alert" className="text-sm text-[var(--color-danger-500)]">
          {t("dealerFinance.filters.invalidRange")}
        </p>
      )}
    </ProviderCard>
  );
}
