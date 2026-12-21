/**
 * @file DealerInvoicesPage.tsx
 * @description Dealer «الفواتير» register on `GET /api/Invoices`.
 *
 * Read-only: the dealer only consults the tax invoices issued for their sales.
 * Results are scoped by the dealer's JWT (same contract as `/api/Orders`), so no
 * seller filter is sent. No search/date filters yet: `FilterBy`/`DateFilterBy`
 * semantics are unverified (BACKEND_VERIFIED_FACTS §12) and a filter that
 * silently does nothing would be a false affordance.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, ReceiptText, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ProviderCard,
  ProviderDataView,
  ProviderEmptyState,
  ProviderPageHeader,
  ProviderStatusPill,
} from "@shared/provider-ui";
import type { ColumnDef } from "@shared/provider-ui";
import { formatOrderDate } from "@shared/lib/formatOrderDate";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import { useDealerInvoices } from "../hooks/useDealerInvoicesQueries";
import { toInvoiceKind } from "../lib/invoiceKind";
import type { Invoice } from "../types";

const PAGE_SIZE = 20;
const DETAIL_ROOT = "/provider/dealer/invoices";

function InvoiceKindPill({ invoice }: { invoice: Invoice }) {
  const { t } = useTranslation();
  const kind = toInvoiceKind(invoice.invoiceType);
  if (kind === "unknown") return <span className="text-[var(--color-muted)]">—</span>;
  return (
    <ProviderStatusPill
      tone={kind === "standard" ? "info" : "neutral"}
      label={t(`dealerInvoices.kind.${kind}Short`)}
    />
  );
}

export function DealerInvoicesPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [pageNumber, setPageNumber] = useState(1);
  const q = useDealerInvoices(pageNumber, PAGE_SIZE);
  const rows = q.data?.items ?? [];
  const totalPages = Math.max(1, q.data?.totalPages ?? 1);
  const isRtl = i18n.dir() === "rtl";
  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;

  const itemsSummary = (row: Invoice) =>
    t("dealerInvoices.itemsSummary", {
      count: row.items?.length ?? 0,
      quantity: row.itemCount,
    });

  const columns: ColumnDef<Invoice>[] = [
    {
      key: "number",
      header: t("dealerInvoices.columns.number"),
      primary: true,
      render: (row) => (
        <Link
          to={`${DETAIL_ROOT}/${row.id}`}
          onClick={(event) => event.stopPropagation()}
          aria-label={t("dealerInvoices.openNumber", { number: row.invoiceNumber })}
          className="font-semibold whitespace-nowrap text-[var(--color-brand-blue)] underline-offset-4 hover:underline focus-visible:underline"
        >
          <bdi dir="ltr">{row.invoiceNumber}</bdi>
        </Link>
      ),
    },
    {
      key: "kind",
      header: t("dealerInvoices.columns.kind"),
      render: (row) => <InvoiceKindPill invoice={row} />,
    },
    {
      key: "customer",
      header: t("dealerInvoices.columns.customer"),
      render: (row) => (
        <bdi className="break-words">
          {row.buyerInformation?.name || row.customerName || t("dealerInvoices.detail.unavailable")}
        </bdi>
      ),
    },
    {
      key: "order",
      header: t("dealerInvoices.columns.order"),
      hideOnMobile: true,
      render: (row) =>
        row.orderNumber ? (
          <bdi dir="ltr" className="whitespace-nowrap text-[var(--color-muted)]">
            {row.orderNumber}
          </bdi>
        ) : (
          <span className="text-[var(--color-muted)]">—</span>
        ),
    },
    {
      key: "date",
      header: t("dealerInvoices.columns.date"),
      render: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatOrderDate(row.issueDate, i18n.language)}
        </span>
      ),
    },
    {
      key: "items",
      header: t("dealerInvoices.columns.items"),
      hideOnMobile: true,
      render: (row) => (
        <span className="whitespace-nowrap text-[var(--color-muted)]">{itemsSummary(row)}</span>
      ),
    },
    {
      key: "total",
      header: t("dealerInvoices.columns.total"),
      align: "end",
      render: (row) => (
        <FinanceMoney
          value={row.totalPrice}
          className="font-semibold text-[var(--color-ink-body)]"
        />
      ),
    },
  ];

  const renderMobileCard = (row: Invoice) => (
    <Link
      to={`${DETAIL_ROOT}/${row.id}`}
      aria-label={t("dealerInvoices.openNumber", { number: row.invoiceNumber })}
      className="block rounded-[var(--radius-lg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-brand-orange)]"
    >
      <ProviderCard interactive className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-[var(--color-muted)]">
              {t("dealerInvoices.columns.number")}
            </p>
            <p className="font-semibold break-all text-[var(--color-brand-blue)]">
              <bdi dir="ltr">{row.invoiceNumber}</bdi>
            </p>
          </div>
          <InvoiceKindPill invoice={row} />
        </div>
        <p className="text-sm break-words text-[var(--color-ink-body)]">
          <bdi>
            {row.buyerInformation?.name ||
              row.customerName ||
              t("dealerInvoices.detail.unavailable")}
          </bdi>
        </p>
        <div className="flex flex-wrap items-end justify-between gap-2 border-t border-[var(--color-divider)] pt-3">
          <div className="text-xs text-[var(--color-muted)]">
            <p className="tabular-nums">{formatOrderDate(row.issueDate, i18n.language)}</p>
            <p>{itemsSummary(row)}</p>
          </div>
          <FinanceMoney
            value={row.totalPrice}
            className="text-base font-bold text-[var(--color-ink-body)]"
          />
        </div>
      </ProviderCard>
    </Link>
  );

  const emptyState = (
    <ProviderEmptyState
      icon={<ReceiptText className="h-8 w-8" aria-hidden />}
      title={t("dealerInvoices.empty.title")}
      description={t("dealerInvoices.empty.description")}
    />
  );

  return (
    <div className="space-y-6">
      <div className="provider-fade-up">
        <ProviderPageHeader
          icon={<ReceiptText className="h-5 w-5" aria-hidden />}
          title={t("dealerInvoices.title")}
          subtitle={t("dealerInvoices.subtitle")}
          actions={
            q.data && q.data.total > 0 ? (
              <span className="rounded-full bg-[var(--color-surface-2)] px-3 py-1 text-sm font-medium text-[var(--color-muted)]">
                {t("dealerInvoices.count", { count: q.data.total })}
              </span>
            ) : undefined
          }
        />
      </div>

      <div className="provider-fade-up" style={{ animationDelay: "40ms" }}>
        {q.isError ? (
          <ProviderEmptyState
            icon={<ReceiptText className="h-8 w-8" aria-hidden />}
            title={t("dealerInvoices.error.title")}
            description={t("dealerInvoices.error.description")}
            action={
              <Button type="button" variant="outline" onClick={() => void q.refetch()}>
                <RotateCw className="me-2 h-4 w-4" aria-hidden />
                {t("dealerInvoices.error.retry")}
              </Button>
            }
          />
        ) : (
          <ProviderDataView
            columns={columns}
            rows={rows}
            getRowKey={(row) => String(row.id)}
            isLoading={q.isLoading}
            emptyState={emptyState}
            renderMobileCard={renderMobileCard}
            onRowClick={(row) => navigate(`${DETAIL_ROOT}/${row.id}`)}
          />
        )}
      </div>

      {!q.isError && totalPages > 1 && (
        <nav
          aria-label={t("dealerInvoices.pagination.label")}
          className="flex items-center justify-center gap-3 text-sm"
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pageNumber <= 1 || q.isFetching}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
          >
            <PrevIcon className="h-4 w-4" aria-hidden />
            {t("dealerInvoices.pagination.previous")}
          </Button>
          <span className="text-[var(--color-muted)] tabular-nums" aria-live="polite">
            {t("dealerInvoices.pagination.page", { page: pageNumber, total: totalPages })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pageNumber >= totalPages || q.isFetching}
            onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
          >
            {t("dealerInvoices.pagination.next")}
            <NextIcon className="h-4 w-4" aria-hidden />
          </Button>
        </nav>
      )}
    </div>
  );
}
