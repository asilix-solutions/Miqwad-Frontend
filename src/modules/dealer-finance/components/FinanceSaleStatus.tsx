import { useTranslation } from "react-i18next";
import { ProviderStatusPill, type StatusPillTone } from "@shared/provider-ui";
import { DEALER_SALE_STATUS, type DealerSaleStatus } from "../types";
import { formatFinanceAmount } from "../lib/financeFormat";

const STATUS_META: Record<DealerSaleStatus, { key: string; tone: StatusPillTone }> = {
  [DEALER_SALE_STATUS.PendingDelivery]: { key: "pendingDelivery", tone: "warning" },
  [DEALER_SALE_STATUS.Earned]: { key: "earned", tone: "info" },
  [DEALER_SALE_STATUS.PaidOut]: { key: "paidOut", tone: "success" },
};

/** Status pill; an Earned line with a partial payout also says how much was paid. */
export function FinanceSaleStatus({
  status,
  paidOutAmount,
  yourEarning,
}: {
  status: DealerSaleStatus;
  paidOutAmount: number;
  yourEarning: number;
}) {
  const { t, i18n } = useTranslation();
  const meta = STATUS_META[status];
  const partiallyPaid = status === DEALER_SALE_STATUS.Earned && paidOutAmount > 0;
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <ProviderStatusPill label={t(`dealerFinance.status.${meta.key}`)} tone={meta.tone} />
      {partiallyPaid && (
        <span className="text-xs text-[var(--color-muted)] tabular-nums">
          {t("dealerFinance.status.partiallyPaid", {
            paid: formatFinanceAmount(paidOutAmount, i18n.language),
            total: formatFinanceAmount(yourEarning, i18n.language),
          })}
        </span>
      )}
    </span>
  );
}
