import { useId } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import { ProviderCard, ProviderInput, ProviderSelect } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { DEALER_SALE_STATUS, type DealerSaleStatus, type FinanceFilters } from "../types";
import { isDateRangeValid } from "../lib/financePeriods";

const ALL = "all";

interface FinanceFiltersBarProps {
  value: FinanceFilters;
  onChange: (next: FinanceFilters) => void;
  onReset: () => void;
  /** Payouts filter only by paid date. */
  showStatus?: boolean;
  disabled?: boolean;
}

/** Inclusive `YYYY-MM-DD` date range (+ optional sale status) shared by finance views. */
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
  const statusOptions = [
    { value: ALL, label: t("dealerFinance.filters.allStatuses") },
    {
      value: String(DEALER_SALE_STATUS.PendingDelivery),
      label: t("dealerFinance.status.pendingDelivery"),
    },
    { value: String(DEALER_SALE_STATUS.Earned), label: t("dealerFinance.status.earned") },
    { value: String(DEALER_SALE_STATUS.PaidOut), label: t("dealerFinance.status.paidOut") },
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
        {showStatus && (
          <div className="min-w-[10rem] flex-1">
            <ProviderSelect
              id={`${uid}-status`}
              label={t("dealerFinance.filters.status")}
              value={value.status ? String(value.status) : ALL}
              options={statusOptions}
              disabled={disabled}
              onValueChange={(next) =>
                onChange({
                  ...value,
                  status: next === ALL ? undefined : (Number(next) as DealerSaleStatus),
                })
              }
            />
          </div>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onReset} disabled={disabled}>
          <RotateCcw aria-hidden className="size-4" />
          {t("dealerFinance.filters.reset")}
        </Button>
      </div>
      {rangeInvalid && (
        <p role="alert" className="text-sm text-[var(--color-danger-500)]">
          {t("dealerFinance.filters.invalidRange")}
        </p>
      )}
    </ProviderCard>
  );
}
