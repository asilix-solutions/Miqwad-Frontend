import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Eye, FileSpreadsheet, FileText, Receipt } from "lucide-react";
import {
  ProviderCard,
  ProviderDataView,
  ProviderEmptyState,
  type ColumnDef,
} from "@shared/provider-ui";
import { Button } from "@/components/ui/button";
import { useToast } from "@shared/components/ui/toastContext";
import { TransactionPagination } from "@modules/transactions/components/TransactionPagination";
import type { DealerSaleLine, FinanceFilters, FinanceScope } from "../types";
import { ALL_SALE_STATUSES, exportSalesCsv, normalizeSelection } from "../api/financeMultiFilter";
import { useDealerSalesQuery, useFetchAllSales } from "../hooks/useDealerFinanceQueries";
import { formatFinanceCount, formatFinanceDate } from "../lib/financeFormat";
import { financeErrorKey, financeServerMessages } from "../lib/financeErrors";
import { downloadBlob } from "../lib/downloadBlob";
import { csvBlobToXlsx, xlsxFileName } from "../lib/csvToXlsx";
import { toApiDate } from "../lib/financePeriods";
import { financePdfFileName, renderFinancePdf } from "../lib/financePdf";
import { buildSalesReport } from "../lib/financeReports";
import { FinanceMoney } from "./FinanceMoney";
import { FinanceSaleStatus } from "./FinanceSaleStatus";
import { FinanceErrorPanel } from "./FinanceErrorPanel";
import { FinanceSaleDetailDialog } from "./FinanceSaleDetailDialog";

const PAGE_SIZE = 20;

interface FinanceSalesProps {
  scope: FinanceScope;
  filters: FinanceFilters;
  enabled: boolean;
  /** Printed on the PDF (dealer or company name). */
  accountName?: string;
}

type ExportFormat = "csv" | "xlsx" | "pdf";

/**
 * Sales table with filtered totals, CSV / Excel / PDF export and per-line
 * breakdown (guide §3.3–§3.5). Every export covers all pages of the filter.
 */
export function FinanceSales({ scope, filters, enabled, accountName }: FinanceSalesProps) {
  const { t, i18n } = useTranslation();
  const [pageState, setPageState] = useState({ filters, page: 1 });
  const [selected, setSelected] = useState<DealerSaleLine | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const fetchAllSales = useFetchAllSales(scope);
  const toast = useToast();
  // A filter change always returns to the first page.
  const page = pageState.filters === filters ? pageState.page : 1;
  const query = useDealerSalesQuery(
    scope,
    filters,
    { pageNumber: page, pageSize: PAGE_SIZE },
    enabled,
  );
  const rows = query.data?.sales.items ?? [];
  const totals = query.data?.totals;

  const productLabel = (row: DealerSaleLine) =>
    row.productName ?? t("dealerFinance.sales.unnamedProduct");
  const orderLabel = (row: DealerSaleLine) =>
    row.orderNumber ?? t("dealerFinance.sales.noOrderNumber", { id: row.orderId });

  // CSV and Excel come from the backend export; the PDF is laid out from the
  // same filtered rows (all pages) with the same totals as the screen.
  const exportSales = async (format: ExportFormat) => {
    setExporting(format);
    try {
      if (format === "pdf") {
        const all = await fetchAllSales(filters);
        const report = buildSalesReport(
          {
            t,
            language: i18n.language,
            dir: i18n.dir() === "rtl" ? "rtl" : "ltr",
            accountName,
            from: filters.from,
            to: filters.to,
            statuses: normalizeSelection(filters.statuses, ALL_SALE_STATUSES),
          },
          all.rows,
          all.totals,
        );
        const pdf = await renderFinancePdf(report);
        downloadBlob(pdf, financePdfFileName("dealer-sales", filters.from, filters.to));
        toast.success(t("dealerFinance.sales.exportedPdf"));
        return;
      }
      const { blob, fileName } = await exportSalesCsv(scope, filters);
      const csvName = fileName ?? `dealer-sales-${toApiDate(new Date())}.csv`;
      if (format === "xlsx") {
        const workbook = await csvBlobToXlsx(blob, i18n.dir() === "rtl");
        downloadBlob(workbook, xlsxFileName(fileName, csvName));
      } else {
        downloadBlob(blob, csvName);
      }
      toast.success(t("dealerFinance.sales.exported"));
    } catch (error) {
      const messages = financeServerMessages(error);
      toast.error(messages[0] ?? t(financeErrorKey(error)));
    } finally {
      setExporting(null);
    }
  };

  const columns: ColumnDef<DealerSaleLine>[] = [
    {
      key: "product",
      header: t("dealerFinance.sales.product"),
      primary: true,
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-56 truncate font-medium">
            <bdi>{productLabel(row)}</bdi>
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            <bdi>{orderLabel(row)}</bdi> · {formatFinanceDate(row.saleDate, i18n.language)}
          </p>
        </div>
      ),
    },
    {
      key: "quantity",
      header: t("dealerFinance.sales.quantity"),
      align: "center",
      hideOnMobile: true,
      render: (row) => formatFinanceCount(row.quantity, i18n.language),
    },
    {
      key: "saleAmount",
      header: t("dealerFinance.sales.saleAmount"),
      align: "end",
      hideOnMobile: true,
      render: (row) => <FinanceMoney value={row.saleAmount} />,
    },
    {
      key: "miqwadFee",
      header: t("dealerFinance.sales.miqwadFee"),
      align: "end",
      hideOnMobile: true,
      render: (row) => <FinanceMoney value={row.miqwadFee} className="text-[var(--color-muted)]" />,
    },
    {
      key: "yourEarning",
      header: t("dealerFinance.sales.yourEarning"),
      align: "end",
      render: (row) => <FinanceMoney value={row.yourEarning} className="font-semibold" />,
    },
    {
      key: "paidOut",
      header: t("dealerFinance.sales.paidOut"),
      align: "end",
      hideOnMobile: true,
      render: (row) => <FinanceMoney value={row.paidOutAmount} />,
    },
    {
      key: "status",
      header: t("dealerFinance.sales.status"),
      render: (row) => (
        <FinanceSaleStatus
          status={row.status}
          paidOutAmount={row.paidOutAmount}
          yourEarning={row.yourEarning}
        />
      ),
    },
  ];

  return (
    <section className="space-y-4" aria-label={t("dealerFinance.sales.title")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-[var(--color-muted)]">
          {query.data
            ? t("dealerFinance.sales.results", {
                count: formatFinanceCount(query.data.sales.totalCount, i18n.language),
              })
            : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting !== null || !enabled || query.data?.sales.totalCount === 0}
            onClick={() => void exportSales("pdf")}
          >
            <FileText aria-hidden className="size-4" />
            {exporting === "pdf"
              ? t("dealerFinance.sales.exporting")
              : t("dealerFinance.sales.exportPdf")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exporting !== null || !enabled || query.data?.sales.totalCount === 0}
            onClick={() => void exportSales("xlsx")}
          >
            <FileSpreadsheet aria-hidden className="size-4" />
            {exporting === "xlsx"
              ? t("dealerFinance.sales.exporting")
              : t("dealerFinance.sales.exportExcel")}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={exporting !== null || !enabled || query.data?.sales.totalCount === 0}
            onClick={() => void exportSales("csv")}
          >
            <Download aria-hidden className="size-4" />
            {exporting === "csv"
              ? t("dealerFinance.sales.exporting")
              : t("dealerFinance.sales.export")}
          </Button>
        </div>
      </div>

      {query.isError ? (
        <FinanceErrorPanel error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="min-w-0 overflow-x-auto" aria-busy={query.isFetching}>
          <ProviderDataView
            columns={columns}
            rows={rows}
            getRowKey={(row) => String(row.orderItemId)}
            isLoading={query.isPending && enabled}
            onRowClick={setSelected}
            rowActions={(row) => (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t("dealerFinance.sales.detailsFor", { name: productLabel(row) })}
                onClick={(event) => {
                  event.stopPropagation();
                  setSelected(row);
                }}
              >
                <Eye aria-hidden className="size-4" />
              </Button>
            )}
            emptyState={
              <ProviderEmptyState
                icon={<Receipt className="h-8 w-8" aria-hidden />}
                title={t("dealerFinance.sales.empty")}
                description={t("dealerFinance.sales.emptyHint")}
              />
            }
          />
        </div>
      )}

      {totals && rows.length > 0 && (
        <ProviderCard className="bg-[var(--color-surface-2)]">
          <p className="mb-3 text-xs font-semibold text-[var(--color-muted)]">
            {t("dealerFinance.sales.totals")}
          </p>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["saleAmount", totals.sales],
                ["miqwadFee", totals.miqwadFee],
                ["yourEarning", totals.yourEarnings],
                ["paidOut", totals.paidOut],
              ] as const
            ).map(([key, amount]) => (
              <div key={key}>
                <dt className="text-xs text-[var(--color-muted)]">
                  {t(`dealerFinance.sales.${key}`)}
                </dt>
                <dd className="text-sm font-semibold text-[var(--color-ink-body)]">
                  <FinanceMoney value={amount} />
                </dd>
              </div>
            ))}
          </dl>
        </ProviderCard>
      )}

      {query.data && query.data.sales.totalPages > 1 && (
        <TransactionPagination
          page={query.data.sales.pageNumber}
          totalPages={query.data.sales.totalPages}
          busy={query.isFetching}
          onPage={(next) => setPageState({ filters, page: next })}
        />
      )}

      <FinanceSaleDetailDialog scope={scope} line={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
