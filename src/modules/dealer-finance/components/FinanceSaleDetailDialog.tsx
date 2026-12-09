import { useTranslation } from "react-i18next";
import { Equal, Minus, Plus } from "lucide-react";
import { ProviderDialog, ProviderSkeleton } from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import type { DealerSaleLine, FinanceScope } from "../types";
import { useDealerSaleDetailQuery } from "../hooks/useDealerFinanceQueries";
import {
  formatFinanceCount,
  formatFinanceDateTime,
  formatFinanceMoneyText,
  formatFinancePercent,
} from "../lib/financeFormat";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceBreakdownRow } from "./FinanceBreakdownRow";
import { FinanceSaleStatus } from "./FinanceSaleStatus";

/** Waterfall: your price → − discount → − coupon → sale amount → − Miqwad fee → your earning. */
export function FinanceSaleDetailDialog({
  scope,
  line,
  onClose,
}: {
  scope: FinanceScope;
  /** Only the id is needed; the dialog loads the full breakdown itself. */
  line: Pick<DealerSaleLine, "orderItemId"> | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const query = useDealerSaleDetailQuery(scope, line?.orderItemId ?? null);
  const detail = query.data;
  return (
    <ProviderDialog
      open={line !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t("dealerFinance.saleDetail.title")}
      description={t("dealerFinance.saleDetail.description")}
      size="md"
      footer={
        <Button type="button" variant="outline" onClick={onClose}>
          {t("dealerFinance.saleDetail.close")}
        </Button>
      }
    >
      {query.isError ? (
        <FinanceErrorPanel error={query.error} />
      ) : !detail ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <ProviderSkeleton key={index} variant="line" width="90%" height={14} />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold text-[var(--color-ink-body)]">
                <bdi>{detail.productName ?? t("dealerFinance.sales.unnamedProduct")}</bdi>
              </p>
              <p className="text-xs text-[var(--color-muted)]">
                <bdi>
                  {detail.orderNumber ??
                    t("dealerFinance.sales.noOrderNumber", { id: detail.orderId })}
                </bdi>{" "}
                · {formatFinanceDateTime(detail.saleDate, i18n.language)}
              </p>
            </div>
            <FinanceSaleStatus
              status={detail.status}
              paidOutAmount={detail.paidOutAmount}
              yourEarning={detail.yourEarning}
            />
          </div>
          <div className="divide-y divide-[var(--color-divider)]">
            <FinanceBreakdownRow
              label={t("dealerFinance.saleDetail.yourPrice")}
              hint={t("dealerFinance.saleDetail.unitPrice", {
                price: formatFinanceMoneyText(detail.yourUnitPrice, i18n.language),
                qty: formatFinanceCount(detail.quantity, i18n.language),
              })}
              value={<FinanceMoney value={detail.yourPriceTotal} />}
            />
            {detail.yourDiscount > 0 && (
              <FinanceBreakdownRow
                label={
                  <>
                    <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("dealerFinance.saleDetail.yourDiscount")}
                  </>
                }
                hint={
                  detail.discountName
                    ? t("dealerFinance.saleDetail.discountName", { name: detail.discountName })
                    : undefined
                }
                value={<FinanceMoney value={detail.yourDiscount} negative />}
                tone="danger"
              />
            )}
            {detail.couponDiscount > 0 && (
              <FinanceBreakdownRow
                label={
                  <>
                    <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("dealerFinance.saleDetail.coupon")}
                  </>
                }
                value={<FinanceMoney value={detail.couponDiscount} negative />}
                tone="danger"
              />
            )}
            {detail.markupAmount > 0 && (
              <FinanceBreakdownRow
                label={
                  <>
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {t("dealerFinance.saleDetail.markup")}
                  </>
                }
                value={<FinanceMoney value={detail.markupAmount} />}
              />
            )}
            <FinanceBreakdownRow
              emphasis
              label={
                <>
                  <Equal className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {t("dealerFinance.saleDetail.saleAmount")}
                </>
              }
              hint={t("dealerFinance.saleDetail.markedUp", {
                price: formatFinanceMoneyText(detail.markedUpUnitPrice, i18n.language),
              })}
              value={<FinanceMoney value={detail.saleAmount} />}
            />
            <FinanceBreakdownRow
              label={
                <>
                  <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {t("dealerFinance.saleDetail.miqwadFee")}
                </>
              }
              hint={t("dealerFinance.saleDetail.rate", {
                rate: formatFinancePercent(detail.commercialRate, i18n.language),
              })}
              value={<FinanceMoney value={detail.miqwadFee} negative />}
              tone="danger"
            />
            <FinanceBreakdownRow
              emphasis
              label={
                <>
                  <Equal className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  {t("dealerFinance.saleDetail.yourEarning")}
                </>
              }
              value={<FinanceMoney value={detail.yourEarning} />}
              tone="success"
            />
            <FinanceBreakdownRow
              label={t("dealerFinance.saleDetail.paid")}
              value={<FinanceMoney value={detail.paidOutAmount} />}
              tone="muted"
            />
          </div>
          <p className="text-xs text-[var(--color-muted)]">{t("dealerFinance.preVatNote")}</p>
        </div>
      )}
    </ProviderDialog>
  );
}
