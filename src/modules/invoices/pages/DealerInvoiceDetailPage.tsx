/**
 * @file DealerInvoiceDetailPage.tsx
 * @description One dealer invoice on `GET /api/Invoices/{id}`, laid out as the
 * tax-invoice document itself (kind + number, dates, seller/buyer, lines,
 * totals, ZATCA QR) so the dealer reads it the way a customer or auditor would.
 *
 * Read-only. Print uses the browser dialog (also "Save as PDF"); the dealer
 * layout hides its chrome in print. Amounts are server values, never recomputed.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { isAxiosError } from "axios";
import { ArrowLeft, ArrowRight, Printer, ReceiptText, RotateCw, ShoppingCart } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import {
  ProviderCard,
  ProviderEmptyState,
  ProviderSkeleton,
  ProviderStatusPill,
} from "@shared/provider-ui";
import { AppError } from "@shared/types/api";
import { formatOrderDate } from "@shared/lib/formatOrderDate";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import { useDealerInvoice } from "../hooks/useDealerInvoicesQueries";
import { DealerInvoiceLines } from "../components/DealerInvoiceLines";
import { DealerInvoiceShare } from "../components/DealerInvoiceShare";
import { QrBoundary } from "../components/InvoiceQrCode";
import { formatInvoiceRate } from "../lib/formatInvoiceAmount";
import { toInvoiceKind } from "../lib/invoiceKind";
import type { Invoice } from "../types";

const LIST_PATH = "/provider/dealer/invoices";

const isAmount = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-[var(--color-muted)]">{label}</dt>
      <dd className="mt-1 text-sm font-medium break-words text-[var(--color-ink-body)]">
        {children}
      </dd>
    </div>
  );
}

function Party({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-4 rounded-[var(--radius-md)] border border-[var(--color-divider)] p-4 sm:p-5">
      <h2 className="text-xs font-semibold tracking-wide text-[var(--color-muted)] uppercase">
        {title}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function TotalRow({
  label,
  children,
  strong,
}: {
  label: ReactNode;
  children: ReactNode;
  strong?: boolean;
}) {
  return (
    <div
      className={
        strong
          ? "flex flex-wrap items-baseline justify-between gap-3 border-t border-[var(--color-divider)] pt-4"
          : "flex flex-wrap items-baseline justify-between gap-3 text-sm"
      }
    >
      <dt
        className={
          strong
            ? "font-semibold text-[var(--color-ink-body)]"
            : "text-[var(--color-ink-secondary)]"
        }
      >
        {label}
      </dt>
      <dd className={strong ? "text-xl font-bold text-[var(--color-brand-blue)]" : "font-medium"}>
        {children}
      </dd>
    </div>
  );
}

function InvoiceTotals({ invoice }: { invoice: Invoice }) {
  const { t, i18n } = useTranslation();
  const coupon = isAmount(invoice.couponDiscountAmount) ? invoice.couponDiscountAmount : 0;
  const rounding = isAmount(invoice.roundingAmount) ? invoice.roundingAmount : 0;
  return (
    <section aria-labelledby="dealer-invoice-totals" className="min-w-0">
      <h2
        id="dealer-invoice-totals"
        className="mb-4 text-base font-semibold text-[var(--color-ink-body)]"
      >
        {t("dealerInvoices.totals.title")}
      </h2>
      <dl className="space-y-3">
        <TotalRow label={t("dealerInvoices.totals.subtotal")}>
          <FinanceMoney value={invoice.subtotal} />
        </TotalRow>
        {invoice.discountAmount > 0 && (
          <TotalRow label={t("dealerInvoices.totals.discount")}>
            <FinanceMoney value={invoice.discountAmount} negative />
          </TotalRow>
        )}
        {coupon > 0 && (
          <TotalRow
            label={
              invoice.couponCode ? (
                <>
                  {t("dealerInvoices.totals.coupon")}{" "}
                  <bdi dir="ltr" className="font-mono">
                    {invoice.couponCode}
                  </bdi>
                </>
              ) : (
                t("dealerInvoices.totals.couponNoCode")
              )
            }
          >
            <FinanceMoney value={coupon} negative />
          </TotalRow>
        )}
        <TotalRow label={t("dealerInvoices.totals.taxable")}>
          <FinanceMoney value={invoice.taxableAmount} />
        </TotalRow>
        <TotalRow
          label={t("dealerInvoices.totals.vat", {
            rate: formatInvoiceRate(invoice.taxRate, i18n.language),
          })}
        >
          <FinanceMoney value={invoice.taxAmount} />
        </TotalRow>
        {rounding !== 0 && (
          <TotalRow label={t("dealerInvoices.totals.rounding")}>
            <FinanceMoney value={rounding} signed />
          </TotalRow>
        )}
        <TotalRow strong label={t("dealerInvoices.totals.total")}>
          <FinanceMoney value={invoice.totalPrice} />
        </TotalRow>
      </dl>
    </section>
  );
}

function InvoiceQr({ payload }: { payload: string }) {
  const { t } = useTranslation();
  const fallback = (
    <p className="max-w-40 text-xs text-[var(--color-muted)]">
      {t("dealerInvoices.detail.qrUnavailable")}
    </p>
  );
  return (
    <figure className="flex shrink-0 flex-col items-center gap-2">
      {payload ? (
        <QrBoundary key={payload} fallback={fallback}>
          <div className="rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-white p-2">
            <QRCodeSVG
              value={payload}
              size={128}
              marginSize={1}
              level="M"
              title={t("dealerInvoices.detail.qrTitle")}
              role="img"
              className="h-auto max-w-full"
            />
          </div>
        </QrBoundary>
      ) : (
        fallback
      )}
      {payload && (
        <figcaption className="max-w-40 text-center text-[11px] leading-4 text-[var(--color-muted)]">
          {t("dealerInvoices.detail.qrHint")}
        </figcaption>
      )}
    </figure>
  );
}

export function DealerInvoiceDetailPage() {
  const { t, i18n } = useTranslation();
  const { id = "" } = useParams<{ id: string }>();
  const q = useDealerInvoice(id);
  const invoice = q.data;
  const BackArrow = i18n.dir() === "rtl" ? ArrowRight : ArrowLeft;

  const backLink = (
    <Button asChild variant="ghost" size="sm">
      <Link to={LIST_PATH}>
        <BackArrow className="h-4 w-4" aria-hidden />
        {t("dealerInvoices.detail.back")}
      </Link>
    </Button>
  );

  const status =
    q.error instanceof AppError
      ? q.error.status
      : isAxiosError(q.error)
        ? q.error.response?.status
        : undefined;
  const notFound = !/^[1-9]\d*$/.test(id) || status === 404;

  if (q.isLoading) {
    return (
      <div className="space-y-6" role="status" aria-label={t("dealerInvoices.detail.loading")}>
        {backLink}
        <ProviderCard className="space-y-6">
          <div className="flex justify-between gap-6">
            <div className="flex-1 space-y-3">
              <ProviderSkeleton width="30%" />
              <ProviderSkeleton width="55%" height={28} />
              <ProviderSkeleton width="70%" />
            </div>
            <ProviderSkeleton width={128} height={128} variant="block" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <ProviderSkeleton height={140} variant="block" />
            <ProviderSkeleton height={140} variant="block" />
          </div>
          <ProviderSkeleton height={180} variant="block" />
        </ProviderCard>
      </div>
    );
  }

  if (notFound || q.isError || !invoice) {
    return (
      <div className="space-y-6">
        {backLink}
        <ProviderEmptyState
          icon={<ReceiptText className="h-8 w-8" aria-hidden />}
          title={t(
            notFound ? "dealerInvoices.detail.notFoundTitle" : "dealerInvoices.detail.errorTitle",
          )}
          description={t(
            notFound
              ? "dealerInvoices.detail.notFoundDescription"
              : "dealerInvoices.detail.errorDescription",
          )}
          action={
            notFound ? undefined : (
              <Button type="button" variant="outline" onClick={() => void q.refetch()}>
                <RotateCw className="me-2 h-4 w-4" aria-hidden />
                {t("dealerInvoices.error.retry")}
              </Button>
            )
          }
        />
      </div>
    );
  }

  const kind = toInvoiceKind(invoice.invoiceType);
  const missing = t("dealerInvoices.detail.unavailable");
  const seller = invoice.facilityInformation;
  const buyer = invoice.buyerInformation;
  const items = invoice.items ?? [];

  return (
    <div className="space-y-6">
      {/* Actions — not part of the printed document */}
      <div className="provider-fade-up flex flex-wrap items-center justify-between gap-3 print:hidden">
        {backLink}
        <div className="flex flex-wrap items-center gap-2">
          {invoice.orderId !== null && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/provider/dealer/orders/${invoice.orderId}`}>
                <ShoppingCart className="h-4 w-4" aria-hidden />
                {t("dealerInvoices.detail.viewOrder")}
              </Link>
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={() => window.print()}
            title={t("dealerInvoices.detail.printHint")}
          >
            <Printer className="h-4 w-4" aria-hidden />
            {t("dealerInvoices.detail.print")}
          </Button>
        </div>
      </div>

      <article
        className="provider-fade-up overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-surface)] shadow-[var(--shadow-provider-md)] print:rounded-none print:shadow-none"
        style={{ animationDelay: "40ms" }}
        aria-labelledby="dealer-invoice-number"
      >
        {/* Brand accent */}
        <div className="h-1.5 bg-[var(--color-brand-blue)]" aria-hidden />

        {/* Document header */}
        <header className="flex flex-col-reverse gap-6 border-b border-[var(--color-divider)] p-5 sm:flex-row sm:items-start sm:justify-between sm:p-8">
          <div className="min-w-0 flex-1 space-y-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-[var(--color-brand-orange)]">
                  {t(`dealerInvoices.kind.${kind}`)}
                </p>
                {invoice.isSelfBilled === true && (
                  <ProviderStatusPill tone="brand" label={t("dealerInvoices.selfBilled")} />
                )}
              </div>
              <h1
                id="dealer-invoice-number"
                className="text-2xl font-bold break-all text-[var(--color-ink-body)] sm:text-3xl"
              >
                <bdi dir="ltr">{invoice.invoiceNumber}</bdi>
              </h1>
              {invoice.isSelfBilled === true && (
                <p className="text-xs text-[var(--color-muted)]">
                  {t("dealerInvoices.selfBilledHint")}
                </p>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Fact label={t("dealerInvoices.detail.issueDate")}>
                <span className="tabular-nums">
                  {formatOrderDate(invoice.issueDate, i18n.language)}
                </span>
              </Fact>
              <Fact label={t("dealerInvoices.detail.supplyDate")}>
                <span className="tabular-nums">
                  {formatOrderDate(invoice.supplyDate, i18n.language)}
                </span>
              </Fact>
              {invoice.orderNumber && (
                <Fact label={t("dealerInvoices.detail.order")}>
                  <bdi dir="ltr">{invoice.orderNumber}</bdi>
                </Fact>
              )}
            </dl>
          </div>
          <InvoiceQr payload={invoice.qrCode} />
        </header>

        <div className="space-y-8 p-5 sm:p-8">
          {/* Parties */}
          <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2">
            <Party title={t("dealerInvoices.detail.seller")}>
              <Fact label={t("dealerInvoices.detail.name")}>
                <bdi>{seller?.name || missing}</bdi>
              </Fact>
              <Fact label={t("dealerInvoices.detail.vat")}>
                <bdi dir="ltr">{seller?.taxIdNumber || missing}</bdi>
              </Fact>
              <Fact label={t("dealerInvoices.detail.register")}>
                <bdi dir="ltr">{seller?.commercialRegister || missing}</bdi>
              </Fact>
              <Fact label={t("dealerInvoices.detail.address")}>
                <bdi>{seller?.address || missing}</bdi>
              </Fact>
            </Party>
            <Party title={t("dealerInvoices.detail.buyer")}>
              {buyer ? (
                <>
                  <Fact label={t("dealerInvoices.detail.name")}>
                    <bdi>{buyer.name || invoice.customerName || missing}</bdi>
                  </Fact>
                  <Fact label={t("dealerInvoices.detail.vat")}>
                    <bdi dir="ltr">{buyer.vatNumber || missing}</bdi>
                  </Fact>
                  <Fact label={t("dealerInvoices.detail.register")}>
                    <bdi dir="ltr">{buyer.commercialRegister || missing}</bdi>
                  </Fact>
                  <Fact label={t("dealerInvoices.detail.address")}>
                    <bdi>{buyer.address || missing}</bdi>
                  </Fact>
                </>
              ) : (
                <>
                  <Fact label={t("dealerInvoices.detail.customer")}>
                    <bdi>{invoice.customerName || missing}</bdi>
                  </Fact>
                  <p className="text-sm text-[var(--color-muted)] sm:col-span-2">
                    {t("dealerInvoices.detail.noBuyerTax")}
                  </p>
                </>
              )}
            </Party>
          </div>

          <DealerInvoiceLines items={items} quantity={invoice.itemCount} />

          {/*
            Totals keep the trailing column like a paper invoice; the dealer-only
            commission card takes the leading one (screen only, hidden in print).
          */}
          <div className="grid items-start gap-6 border-t border-[var(--color-divider)] pt-6 md:grid-cols-2 print:grid-cols-2">
            <div className="min-w-0 md:col-start-2 md:row-start-1 print:col-start-2 print:row-start-1">
              <InvoiceTotals invoice={invoice} />
            </div>
            <div className="min-w-0 md:col-start-1 md:row-start-1">
              <DealerInvoiceShare items={items} />
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
