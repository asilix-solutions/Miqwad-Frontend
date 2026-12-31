/**
 * Read-only view of the cancellation fee rules, and the loading/error frame it
 * shares with the editor. Rates are changed in Settings, not here.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { orderStatusFromNumber } from "@modules/orders/lib/orderEnums";
import { FEE_RULE_STATUSES, type CancellationFeeRule } from "../api/cancellationFeeRulesApi";
import { useCancellationFeeRulesQuery } from "../hooks/useCancellationFeeRules";

interface FrameProps {
  children: (rules: CancellationFeeRule[]) => ReactNode;
}

/** Rates already on screen stay there when a later read fails. */
export function TowTruckFeeRulesFrame({ children }: FrameProps) {
  const { t } = useTranslation();
  const rules = useCancellationFeeRulesQuery();

  if (rules.isPending) {
    return (
      <div className="space-y-3 py-2" role="status" aria-label={t("towTruck.loading")}>
        {FEE_RULE_STATUSES.map((status) => (
          <div key={status} className="bg-ink-50 h-14 animate-pulse rounded-xl" />
        ))}
      </div>
    );
  }
  return (
    <>
      {rules.isError && (
        <div
          className="border-danger-200 bg-danger-50 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
          role="alert"
        >
          <p className="text-danger-700 text-sm font-bold">{t("towTruck.feeRulesLoadFailed")}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            loading={rules.isFetching}
            onClick={() => void rules.refetch()}
          >
            {!rules.isFetching && <RefreshCw size={13} aria-hidden="true" />}
            {t("towTruck.retry")}
          </Button>
        </div>
      )}
      {rules.data && children(rules.data)}
    </>
  );
}

export function TowTruckFeeRulesList() {
  const { t } = useTranslation();
  return (
    <TowTruckFeeRulesFrame>
      {(rules) => (
        <ul aria-label={t("towTruck.feeRulesTitle")}>
          {FEE_RULE_STATUSES.map((status) => {
            const rule = rules.find((item) => item.orderStatus === status);
            return (
              <li
                key={status}
                className="border-ink-100 flex items-center justify-between gap-4 border-b py-4 last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="text-ink-900 text-sm font-bold">
                    {t(`towTruck.fltStatus_${orderStatusFromNumber(status)}`)}
                  </p>
                  {!rule?.isActive && (
                    <p className="text-ink-500 text-xs">{t("towTruck.feeRuleTypedByHand")}</p>
                  )}
                </div>
                {rule?.isActive ? (
                  <span dir="ltr" className="text-brand-blue text-lg font-bold">
                    {rule.percentage}%
                  </span>
                ) : (
                  <Badge variant="neutral" size="md">
                    {t(rule ? "towTruck.feeRulePaused" : "towTruck.feeRuleUnset")}
                  </Badge>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </TowTruckFeeRulesFrame>
  );
}
