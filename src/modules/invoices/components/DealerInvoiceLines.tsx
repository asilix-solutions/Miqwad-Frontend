/**
 * @file DealerInvoiceLines.tsx
 * @description Invoice lines for the dealer invoice document.
 *
 * A real table on wide screens and in print (so a printed invoice always keeps
 * comparable columns), stacked cards below `md`. Optional columns appear only
 * when the payload carries them: discount when any line is discounted, VAT and
 * line total when the newer per-line tax fields are present, dealer when the
 * invoice mixes several providers. All amounts are the server's, never recomputed.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FinanceMoney } from "@modules/dealer-finance/components/FinanceMoney";
import type { InvoiceLineItem } from "../types";

const isAmount = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

interface Column {
  key: string;
  header: string;
  numeric?: boolean;
  render: (item: InvoiceLineItem) => ReactNode;
}

export function DealerInvoiceLines({
  items,
  quantity,
}: {
  items: InvoiceLineItem[];
  quantity: number;
}) {
  const { t, i18n } = useTranslation();
  const unavailable = t("dealerInvoices.detail.unavailable");

  const discountOf = (item: InvoiceLineItem) =>
    isAmount(item.itemDiscount) ? item.itemDiscount : isAmount(item.offer) ? item.offer : 0;
  const hasDiscount = items.some((item) => discountOf(item) > 0);
  const hasLineTax = items.some((item) => isAmount(item.taxAmount) && isAmount(item.lineTotal));
  const providers = new Set(items.map((item) => item.providerName?.trim()).filter(Boolean));
  const showProvider = providers.size > 1;

  const money = (value: number) => <FinanceMoney value={value} />;
  const productCell = (item: InvoiceLineItem) => {
    const discountLabel = item.discountName || item.offerName;
    return (
      <>
        <bdi className="font-medium text-[var(--color-ink-body)]">
          {item.serviceName || unavailable}
        </bdi>
        {discountLabel && (
          <span className="mt-0.5 block text-xs text-[var(--color-success-500)]">
            <bdi>{discountLabel}</bdi>
          </span>
        )}
      </>
    );
  };

  const columns: Column[] = [
    { key: "product", header: t("dealerInvoices.lines.product"), render: productCell },
    ...(showProvider
      ? [
          {
            key: "provider",
            header: t("dealerInvoices.lines.provider"),
            render: (item: InvoiceLineItem) => <bdi>{item.providerName || unavailable}</bdi>,
          },
        ]
      : []),
    {
      key: "unitPrice",
      header: t("dealerInvoices.lines.unitPrice"),
      numeric: true,
      render: (item) => money(item.price),
    },
    {
      key: "quantity",
      header: t("dealerInvoices.lines.quantity"),
      numeric: true,
      render: (item) => (
        <span className="tabular-nums">{item.quantity.toLocaleString(i18n.language)}</span>
      ),
    },
    ...(hasDiscount
      ? [
          {
            key: "discount",
            header: t("dealerInvoices.lines.discount"),
            numeric: true,
            render: (item: InvoiceLineItem) =>
              discountOf(item) > 0 ? <FinanceMoney value={discountOf(item)} negative /> : "—",
          },
        ]
      : []),
    {
      key: "net",
      header: t("dealerInvoices.lines.net"),
      numeric: true,
      render: (item) =>
        money(isAmount(item.netPreTaxAmount) ? item.netPreTaxAmount : item.netAmount),
    },
    ...(hasLineTax
      ? [
          {
            key: "vat",
            header: t("dealerInvoices.lines.vat"),
            numeric: true,
            render: (item: InvoiceLineItem) =>
              isAmount(item.taxAmount) ? money(item.taxAmount) : "—",
          },
          {
            key: "total",
            header: t("dealerInvoices.lines.total"),
            numeric: true,
            render: (item: InvoiceLineItem) =>
              isAmount(item.lineTotal) ? (
                <FinanceMoney value={item.lineTotal} className="font-semibold" />
              ) : (
                "—"
              ),
          },
        ]
      : []),
  ];

  return (
    <section aria-labelledby="dealer-invoice-lines" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="dealer-invoice-lines"
          className="text-base font-semibold text-[var(--color-ink-body)]"
        >
          {t("dealerInvoices.lines.title")}
        </h2>
        <p className="text-sm text-[var(--color-muted)]">
          {t("dealerInvoices.lines.summary", {
            lines: items.length.toLocaleString(i18n.language),
            quantity: quantity.toLocaleString(i18n.language),
          })}
        </p>
      </div>

      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--color-muted)]">
          {t("dealerInvoices.lines.empty")}
        </p>
      ) : (
        <>
          {/* Wide screens + print: comparable columns */}
          <div className="hidden overflow-x-auto rounded-[var(--radius-md)] border border-[var(--color-divider)] md:block print:block print:overflow-visible">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface-2)] text-xs text-[var(--color-muted)]">
                <tr>
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className={`px-4 py-3 font-medium whitespace-nowrap ${col.numeric ? "text-end" : "text-start"}`}
                    >
                      {col.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-divider)]">
                {items.map((item) => (
                  <tr key={item.id} className="align-top">
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={
                          col.numeric
                            ? "px-4 py-3 text-end whitespace-nowrap"
                            : "max-w-72 min-w-40 px-4 py-3 break-words"
                        }
                      >
                        {col.render(item)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Small screens: one card per line */}
          <ul className="space-y-3 md:hidden print:hidden">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-[var(--radius-md)] border border-[var(--color-divider)] p-4"
              >
                <div className="mb-3 text-sm">{productCell(item)}</div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {columns
                    .filter((col) => col.key !== "product")
                    .map((col) => (
                      <div key={col.key} className="min-w-0">
                        <dt className="text-xs text-[var(--color-muted)]">{col.header}</dt>
                        <dd className="mt-0.5">{col.render(item)}</dd>
                      </div>
                    ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
