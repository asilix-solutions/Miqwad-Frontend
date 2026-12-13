/**
 * Builds the sales / transactions PDF reports from the full filtered data set
 * (every page, not only the rows on screen). Labels come from i18n; numbers
 * use the same formatters as the screens (Western digits, 2 decimals).
 */
import type { TFunction } from "i18next";
import {
  ACCOUNT_TRANSACTION_TYPE,
  DEALER_SALE_STATUS,
  type AccountTransaction,
  type AccountTransactionType,
  type DealerSaleLine,
  type DealerSaleStatus,
  type FinanceTotals,
} from "../types";
import {
  formatFinanceAmount,
  formatFinanceCount,
  formatFinanceDate,
  formatFinanceDateTime,
  formatFinanceUtcDate,
} from "./financeFormat";
import type { FinancePdfReport, PdfField } from "./financePdf";

export const SALE_STATUS_KEY: Record<DealerSaleStatus, string> = {
  [DEALER_SALE_STATUS.PendingDelivery]: "pendingDelivery",
  [DEALER_SALE_STATUS.Earned]: "earned",
  [DEALER_SALE_STATUS.PaidOut]: "paidOut",
};

export const TRANSACTION_TYPE_KEY: Record<AccountTransactionType, string> = {
  [ACCOUNT_TRANSACTION_TYPE.Earning]: "earning",
  [ACCOUNT_TRANSACTION_TYPE.EarningReversed]: "earningReversed",
  [ACCOUNT_TRANSACTION_TYPE.Payout]: "payout",
  [ACCOUNT_TRANSACTION_TYPE.PayoutVoided]: "payoutVoided",
};

interface ReportContext {
  t: TFunction;
  language: string;
  dir: "rtl" | "ltr";
  accountName?: string;
  from?: string;
  to?: string;
}

/** `YYYY-MM-DD` filter day → "1 Dec 2026" in the viewer's language. */
function formatDay(day: string, language: string): string {
  return formatFinanceUtcDate(`${day}T00:00:00Z`, language);
}

function periodText({ t, language, from: rawFrom, to: rawTo }: ReportContext): string {
  const from = rawFrom ? formatDay(rawFrom, language) : undefined;
  const to = rawTo ? formatDay(rawTo, language) : undefined;
  if (from && to) return t("dealerFinance.pdf.periodRange", { from, to });
  if (from) return t("dealerFinance.pdf.periodFrom", { from });
  if (to) return t("dealerFinance.pdf.periodTo", { to });
  return t("dealerFinance.pdf.allTime");
}

function baseMeta(context: ReportContext, rows: number, filterField: PdfField): PdfField[] {
  const { t, language } = context;
  return [
    { label: t("dealerFinance.pdf.period"), value: periodText(context) },
    filterField,
    { label: t("dealerFinance.pdf.rows"), value: formatFinanceCount(rows, language) },
    {
      label: t("dealerFinance.pdf.generatedAt"),
      value: formatFinanceDateTime(new Date().toISOString(), language),
    },
  ];
}

function common(context: ReportContext) {
  const { t } = context;
  return {
    dir: context.dir,
    lang: context.language,
    brand: t("dealerFinance.pdf.brand"),
    subtitle: t("dealerFinance.pdf.subtitle"),
    account: context.accountName
      ? { label: t("dealerFinance.pdf.account"), value: context.accountName }
      : undefined,
    totalsLabel: t("dealerFinance.pdf.totalsRow"),
    issuer: t("dealerFinance.pdf.issuer"),
    footerNote: t("dealerFinance.pdf.currencyNote"),
    pageLabel: (page: number, pages: number) => t("dealerFinance.pdf.page", { page, pages }),
  };
}

export function buildSalesReport(
  context: ReportContext & { statuses: readonly DealerSaleStatus[] },
  rows: DealerSaleLine[],
  totals: FinanceTotals,
): FinancePdfReport<DealerSaleLine> {
  const { t, language } = context;
  const money = (value: number) => formatFinanceAmount(value, language);
  const statusLabel = (status: DealerSaleStatus) =>
    t(`dealerFinance.status.${SALE_STATUS_KEY[status]}`);
  return {
    ...common(context),
    title: t("dealerFinance.sales.pdfTitle"),
    meta: baseMeta(context, rows.length, {
      label: t("dealerFinance.pdf.statuses"),
      value:
        context.statuses.length === 0
          ? t("dealerFinance.filters.allStatuses")
          : context.statuses.map(statusLabel).join("، "),
    }),
    columns: [
      {
        header: t("dealerFinance.sales.date"),
        width: "10%",
        value: (row) => formatFinanceDate(row.saleDate, language),
      },
      {
        header: t("dealerFinance.sales.order"),
        width: "12%",
        value: (row) =>
          row.orderNumber ?? t("dealerFinance.sales.noOrderNumber", { id: row.orderId }),
      },
      {
        header: t("dealerFinance.sales.product"),
        value: (row) => row.productName ?? t("dealerFinance.sales.unnamedProduct"),
      },
      {
        header: t("dealerFinance.sales.quantity"),
        width: "6%",
        align: "center",
        value: (row) => formatFinanceCount(row.quantity, language),
        total: formatFinanceCount(totals.units, language),
      },
      {
        header: t("dealerFinance.sales.saleAmount"),
        width: "10%",
        align: "end",
        value: (row) => money(row.saleAmount),
        total: money(totals.sales),
      },
      {
        header: t("dealerFinance.sales.miqwadFee"),
        width: "9%",
        align: "end",
        value: (row) => money(row.miqwadFee),
        tone: () => "muted",
        total: money(totals.miqwadFee),
      },
      {
        header: t("dealerFinance.sales.yourEarning"),
        width: "10%",
        align: "end",
        value: (row) => money(row.yourEarning),
        total: money(totals.yourEarnings),
      },
      {
        header: t("dealerFinance.sales.paidOut"),
        width: "9%",
        align: "end",
        value: (row) => money(row.paidOutAmount),
        total: money(totals.paidOut),
      },
      {
        header: t("dealerFinance.sales.status"),
        width: "10%",
        value: (row) => statusLabel(row.status),
      },
    ],
    rows,
    summary: {
      title: t("dealerFinance.pdf.summary"),
      fields: [
        { label: t("dealerFinance.sales.saleAmount"), value: money(totals.sales) },
        { label: t("dealerFinance.sales.miqwadFee"), value: money(totals.miqwadFee) },
        {
          label: t("dealerFinance.sales.yourEarning"),
          value: money(totals.yourEarnings),
          highlight: true,
        },
        { label: t("dealerFinance.sales.paidOut"), value: money(totals.paidOut) },
        {
          label: t("dealerFinance.summary.balanceDue"),
          value: money(totals.balanceDue),
          tone: totals.balanceDue < 0 ? "danger" : undefined,
        },
      ],
    },
  };
}

export function buildTransactionsReport(
  context: ReportContext & {
    types: readonly AccountTransactionType[];
    balances?: { opening: number; closing: number };
    describe: (row: AccountTransaction) => string;
  },
  rows: AccountTransaction[],
): FinancePdfReport<AccountTransaction> {
  const { t, language, balances } = context;
  const money = (value: number) => formatFinanceAmount(value, language);
  const signed = (value: number) => (value > 0 ? `+${money(value)}` : money(value));
  const typeLabel = (type: AccountTransactionType) =>
    t(`dealerFinance.transactions.types.${TRANSACTION_TYPE_KEY[type]}`);
  const listed = rows.reduce((total, row) => total + row.amount, 0);
  const fields: PdfField[] = balances
    ? [
        { label: t("dealerFinance.transactions.openingBalance"), value: money(balances.opening) },
        {
          label: t("dealerFinance.transactions.netChange"),
          value: signed(balances.closing - balances.opening),
        },
        {
          label: t("dealerFinance.transactions.closingBalance"),
          value: money(balances.closing),
          tone: balances.closing < 0 ? "danger" : undefined,
          highlight: balances.closing >= 0,
        },
      ]
    : [];
  return {
    ...common(context),
    title: t("dealerFinance.transactions.pdfTitle"),
    meta: baseMeta(context, rows.length, {
      label: t("dealerFinance.pdf.types"),
      value:
        context.types.length === 0
          ? t("dealerFinance.transactions.allTypes")
          : context.types.map(typeLabel).join("، "),
    }),
    columns: [
      {
        header: t("dealerFinance.transactions.date"),
        width: "16%",
        value: (row) => formatFinanceDateTime(row.effectiveAt, language),
      },
      {
        header: t("dealerFinance.transactions.type"),
        width: "13%",
        value: (row) => typeLabel(row.type),
      },
      {
        header: t("dealerFinance.transactions.entry"),
        value: (row) => [context.describe(row), row.reason].filter(Boolean).join(" — "),
      },
      {
        header: t("dealerFinance.transactions.amount"),
        width: "13%",
        align: "end",
        value: (row) => signed(row.amount),
        tone: (row) => (row.amount < 0 ? "danger" : "success"),
        // Net of the listed rows (follows the type filter).
        total: signed(Math.round(listed * 100) / 100),
      },
      {
        header: t("dealerFinance.transactions.balanceAfter"),
        width: "14%",
        align: "end",
        value: (row) => money(row.balanceAfter),
        total: "",
      },
    ],
    rows,
    summary:
      fields.length > 0 ? { title: t("dealerFinance.pdf.periodSummary"), fields } : undefined,
  };
}
