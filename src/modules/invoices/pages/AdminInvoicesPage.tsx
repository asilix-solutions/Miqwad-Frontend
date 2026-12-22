/**
 * @file AdminInvoicesPage.tsx
 * @description Read-only invoice register in two sections: invoices sold by
 * dealers (filterable by dealer) and every other invoice. The section, filter,
 * sort and page live in the URL.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@shared/components/DataTable";
import { formatOrderDate } from "@shared/lib/formatOrderDate";
import { ProviderSelect, ProviderTabs } from "@shared/provider-ui";
import { dealerDisplayName } from "@modules/dealer-finance/lib/dealerName";
import { useAdminInvoiceRegister } from "../hooks/useInvoicesQueries";
import { formatInvoiceAmount } from "../lib/formatInvoiceAmount";
import {
  INVOICE_GROUPS,
  dealersWithInvoices,
  invoicePage,
  invoiceProviderNames,
  readInvoicesState,
  splitInvoices,
  visibleInvoices,
  writeInvoicesState,
  type AdminInvoicesState,
  type InvoiceGroup,
  type InvoiceSort,
} from "../lib/adminInvoiceGroups";
import type { Invoice } from "../types";
import { InvoicesEmptyState } from "../components/InvoicesEmptyState";

const ALL_DEALERS = "all";

export function AdminInvoicesPage() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useMemo(() => readInvoicesState(searchParams), [searchParams]);
  const q = useAdminInvoiceRegister();
  const register = q.data;

  const groups = useMemo(
    () => (register ? splitInvoices(register.invoices, register.dealers) : undefined),
    [register],
  );
  const dealers = useMemo(
    () => (register && groups ? dealersWithInvoices(groups.dealers, register.dealers) : []),
    [register, groups],
  );
  const filtered = useMemo(() => (groups ? visibleInvoices(groups, state) : []), [groups, state]);
  const { page, totalPages, rows } = invoicePage(filtered, state.page);
  const isDealers = state.group === "dealers";
  const update = (change: Partial<AdminInvoicesState>) =>
    setSearchParams(writeInvoicesState(state, change));

  const dealerNames = new Map(
    dealers.map(({ id, name }) => [id, dealerDisplayName({ dealerId: id, dealerName: name }, t)]),
  );
  const dealerOptions = [
    { value: ALL_DEALERS, label: t("adminInvoices.allDealers") },
    ...dealers.map(({ id, count }) => ({
      value: String(id),
      label: t("adminInvoices.dealerOption", {
        name: dealerNames.get(id),
        count,
        interpolation: { escapeValue: false },
      }),
    })),
  ];
  // A shared link may name a dealer without invoices; keep the control truthful.
  if (state.dealerId !== null && !dealerNames.has(state.dealerId))
    dealerOptions.push({
      value: String(state.dealerId),
      label: dealerDisplayName(
        {
          dealerId: state.dealerId,
          dealerName: register?.dealers.find(({ id }) => id === state.dealerId)?.name ?? null,
        },
        t,
      ),
    });

  const partyColumns: DataTableColumn<Invoice>[] = isDealers
    ? [
        {
          key: "dealer",
          header: t("adminInvoices.dealer"),
          className: "min-w-40 max-w-72 whitespace-normal break-words",
          render: (row) => (
            <bdi>
              {(row.sellerId !== null && dealerNames.get(row.sellerId)) ||
                row.facilityInformation?.name ||
                t("invoices.unavailable")}
            </bdi>
          ),
        },
      ]
    : [
        {
          key: "customerName",
          header: t("invoices.buyer"),
          className: "min-w-40 max-w-72 whitespace-normal break-words",
          render: (row) => <bdi>{row.customerName || t("invoices.unavailable")}</bdi>,
        },
        {
          key: "provider",
          header: t("adminInvoices.provider"),
          className: "min-w-40 max-w-72 whitespace-normal break-words",
          render: (row) => (
            <bdi>{invoiceProviderNames(row).join("، ") || t("adminInvoices.noProvider")}</bdi>
          ),
        },
      ];
  const columns: DataTableColumn<Invoice>[] = [
    {
      key: "invoiceNumber",
      header: t("invoices.colCode"),
      render: (row) => (
        <Link
          className="font-semibold text-[var(--color-brand-blue)] underline-offset-4 hover:underline focus-visible:outline-2"
          to={`/admin/invoices/${row.id}`}
          state={{ registerSearch: searchParams.toString() }}
        >
          <bdi>{row.invoiceNumber}</bdi>
        </Link>
      ),
    },
    ...partyColumns,
    {
      key: "orderNumber",
      header: t("invoices.orderReference"),
      render: (row) => <bdi>{row.orderNumber ?? t("invoices.noOrder")}</bdi>,
    },
    {
      key: "issueDate",
      header: t("invoices.colDate"),
      render: (row) => formatOrderDate(row.issueDate, i18n.language),
    },
    {
      key: "itemCount",
      header: t("invoices.totalQuantity"),
      render: (row) => row.itemCount.toLocaleString(i18n.language),
    },
    {
      key: "totalPrice",
      header: t("invoices.colAmount"),
      className: "text-end font-semibold tabular-nums",
      render: (row) => <bdi>{formatInvoiceAmount(row.totalPrice, i18n.language)}</bdi>,
    },
  ];
  const emptyKey = isDealers && state.dealerId !== null ? "dealer" : state.group;

  return (
    <div className="min-w-0 space-y-5 p-4 sm:p-6">
      <header className="flex items-start gap-3">
        <ReceiptText className="mt-1 size-6 shrink-0 text-[var(--color-brand-blue)]" aria-hidden />
        <div>
          <h1 className="text-xl font-bold">{t("invoices.title")}</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">{t("invoices.subtitle")}</p>
        </div>
      </header>

      <div className="space-y-2">
        <nav aria-label={t("adminInvoices.tabsLabel")}>
          <ProviderTabs
            tabs={INVOICE_GROUPS.map((group) => ({
              value: group,
              label: t(`adminInvoices.tabs.${group}`),
              count: groups?.[group].length,
            }))}
            value={state.group}
            onChange={(group) => update({ group: group as InvoiceGroup, dealerId: null })}
          />
        </nav>
        <p className="text-sm text-[var(--color-muted)]">
          {t(`adminInvoices.hint.${state.group}`)}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        {isDealers && (
          <div className="w-full sm:w-72">
            <ProviderSelect
              id="invoice-dealer"
              label={t("adminInvoices.dealer")}
              value={state.dealerId === null ? ALL_DEALERS : String(state.dealerId)}
              options={dealerOptions}
              disabled={!register}
              onValueChange={(value) =>
                update({ dealerId: value === ALL_DEALERS ? null : Number(value) })
              }
            />
          </div>
        )}
        <div className="w-full sm:w-52">
          <ProviderSelect
            id="invoice-sort"
            label={t("invoices.sortLabel")}
            value={state.sort}
            options={[
              { value: "default", label: t("invoices.sortDefault") },
              { value: "desc", label: t("invoices.sortHighest") },
              { value: "asc", label: t("invoices.sortLowest") },
            ]}
            onValueChange={(value) => update({ sort: value as InvoiceSort })}
          />
        </div>
      </div>

      {register?.isTruncated && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--color-warning-500)]/40 bg-[var(--color-warning-50)] p-3 text-sm text-[var(--color-ink-body)]"
        >
          <AlertTriangle
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-[var(--color-warning-500)]"
          />
          {t("adminInvoices.truncated", {
            shown: register.invoices.length.toLocaleString(i18n.language),
            total: register.serverTotal.toLocaleString(i18n.language),
          })}
        </p>
      )}
      <div role="status" className="min-h-5 text-sm text-[var(--color-muted)]">
        {q.isFetching
          ? t("invoices.loading")
          : register
            ? t("invoices.recordCount", { count: filtered.length })
            : ""}
      </div>
      {q.isError && (
        <Button variant="outline" onClick={() => void q.refetch()}>
          {t("invoices.retry")}
        </Button>
      )}
      {register && filtered.length === 0 ? (
        <InvoicesEmptyState
          title={t(`adminInvoices.empty.${emptyKey}.title`)}
          description={t(`adminInvoices.empty.${emptyKey}.description`)}
        />
      ) : (
        <div aria-busy={q.isFetching}>
          <DataTable
            columns={columns}
            rows={rows}
            isLoading={q.isLoading}
            isError={q.isError && !register}
            errorText={t("invoices.errorTitle")}
            getRowKey={(row) => String(row.id)}
          />
        </div>
      )}
      {totalPages > 1 && (
        <nav
          aria-label={t("invoices.pagination")}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => update({ page: page - 1 })}
          >
            {t("common.back")}
          </Button>
          <span className="text-sm tabular-nums">
            {t("invoices.pageOf", { page, total: totalPages })}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => update({ page: page + 1 })}
          >
            {t("common.next")}
          </Button>
        </nav>
      )}
    </div>
  );
}
