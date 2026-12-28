import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ProviderSkeleton } from "@shared/provider-ui";
import { FinanceBreakdownRow } from "@modules/dealer-finance/components/FinanceBreakdownRow";
import { FinanceInlineError } from "@modules/dealer-finance/components/FinanceErrorPanel";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import { useDealerOrderSalesQuery } from "@modules/dealer-finance/hooks/useDealerFinanceQueries";
import type { OrderDetail } from "../types";

/**
 * What the dealer earns from an order, as recorded by the backend at the time of
 * sale. Renders nothing when the order has no sale of this dealer (unpaid,
 * cancelled, or only other dealers' products).
 */
export function DealerOrderEarnings({ order }: { order: OrderDetail }) {
  const { t } = useTranslation();
  const itemIds =
    order.status === "cancelled"
      ? []
      : order.items
          .map((item) => Number(item.id))
          .filter((id) => Number.isSafeInteger(id) && id > 0);
  const { totals, isPending, error, retry } = useDealerOrderSalesQuery({ kind: "dealer" }, itemIds);

  if (!isPending && !error && !totals) return null;
  return (
    <section
      aria-label={t("dealer.orders.detail.earningsTitle")}
      aria-busy={isPending}
      className="mt-1 rounded-[var(--radius-sm)] bg-[var(--color-surface-2)] p-3"
    >
      <h3 className="text-sm font-semibold text-[var(--color-ink-body)]">
        {t("dealer.orders.detail.earningsTitle")}
      </h3>
      {error ? (
        <div className="mt-3 space-y-3">
          <FinanceInlineError error={error} />
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            {t("common.retry")}
          </Button>
        </div>
      ) : !totals ? (
        <div className="mt-3 space-y-3">
          <ProviderSkeleton width="90%" height={14} />
          <ProviderSkeleton width="80%" height={14} />
          <ProviderSkeleton width="85%" height={14} />
        </div>
      ) : (
        <>
          <div className="mt-1 divide-y divide-[var(--color-divider)]">
            <FinanceBreakdownRow
              label={t("dealerFinance.saleDetail.saleAmount")}
              value={<FinanceMoney value={totals.saleAmount} />}
            />
            <FinanceBreakdownRow
              label={t("dealerFinance.saleDetail.miqwadFee")}
              value={<FinanceMoney value={totals.miqwadFee} negative />}
              tone="danger"
            />
            <FinanceBreakdownRow
              emphasis
              label={t("dealerFinance.saleDetail.yourEarning")}
              value={<FinanceMoney value={totals.yourEarning} />}
              tone="success"
            />
          </div>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {t("dealer.orders.detail.earningsNote")}
          </p>
        </>
      )}
    </section>
  );
}
