/**
 * @file DealerInvoiceShare.tsx
 * @description Miqwad's commission on an invoice, for the dealer's eyes only.
 *
 * Reads the per-line `appliedCommercialRate`, `miqwadShare` and
 * `merchantEntitlement` the invoice API sends; nothing is computed except the
 * sum of the server's line values. Renders nothing when the payload has no such
 * fields. Hidden in print: commission is not part of the tax-invoice document.
 */
import { useTranslation } from "react-i18next";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import { formatFinancePercent } from "@modules/dealer-finance/lib/financeFormat";
import type { InvoiceLineItem } from "../types";

const isAmount = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** Sums server line values in halalas to avoid binary-float drift. */
function sumAmounts(values: number[]): number {
  return values.reduce((total, value) => total + Math.round(value * 100), 0) / 100;
}

export function DealerInvoiceShare({ items }: { items: InvoiceLineItem[] }) {
  const { t, i18n } = useTranslation();
  const lines = items.filter(
    (item) => isAmount(item.miqwadShare) && isAmount(item.merchantEntitlement),
  );
  if (lines.length === 0) return null;

  const rates = [...new Set(lines.map((item) => item.appliedCommercialRate).filter(isAmount))];
  const rateLabel =
    rates.length === 1
      ? formatFinancePercent(rates[0], i18n.language)
      : rates.length > 1
        ? t("dealerInvoices.share.mixedRates")
        : "—";
  const totalMiqwad = sumAmounts(lines.map((item) => item.miqwadShare as number));
  const totalMerchant = sumAmounts(lines.map((item) => item.merchantEntitlement as number));

  return (
    <section
      aria-labelledby="dealer-invoice-share"
      className="min-w-0 rounded-[var(--radius-md)] border border-[var(--color-brand-100)] bg-[var(--color-brand-50)] p-4 sm:p-5 print:hidden"
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <h2
          id="dealer-invoice-share"
          className="text-base font-semibold text-[var(--color-ink-body)]"
        >
          {t("dealerInvoices.share.title")}
        </h2>
        <span className="rounded-full bg-[var(--color-surface)] px-3 py-1 text-sm font-semibold text-[var(--color-brand-orange)] tabular-nums">
          {t("dealerInvoices.share.rate")}: <bdi>{rateLabel}</bdi>
        </span>
      </div>

      {lines.length > 1 && (
        <ul className="mb-4 space-y-3 border-b border-[var(--color-brand-100)] pb-4 text-sm">
          {lines.map((item) => (
            <li key={item.id} className="space-y-1">
              <p className="font-medium break-words text-[var(--color-ink-body)]">
                <bdi>{item.serviceName || t("dealerInvoices.detail.unavailable")}</bdi>
                {isAmount(item.appliedCommercialRate) && (
                  <span className="ms-2 text-xs text-[var(--color-muted)]">
                    <bdi>{formatFinancePercent(item.appliedCommercialRate, i18n.language)}</bdi>
                  </span>
                )}
              </p>
              <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[var(--color-ink-secondary)]">
                <span>
                  {t("dealerInvoices.share.miqwad")}:{" "}
                  <FinanceMoney value={item.miqwadShare as number} />
                </span>
                <span>
                  {t("dealerInvoices.share.merchant")}:{" "}
                  <FinanceMoney value={item.merchantEntitlement as number} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <dl className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3 text-sm">
          <dt className="text-[var(--color-ink-secondary)]">
            {t("dealerInvoices.share.totalMiqwad")}
          </dt>
          <dd className="font-medium">
            <FinanceMoney value={totalMiqwad} />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <dt className="font-semibold text-[var(--color-ink-body)]">
            {t("dealerInvoices.share.totalMerchant")}
          </dt>
          <dd className="text-lg font-bold text-[var(--color-success-500)]">
            <FinanceMoney value={totalMerchant} />
          </dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-[var(--color-muted)]">{t("dealerInvoices.share.note")}</p>
    </section>
  );
}
