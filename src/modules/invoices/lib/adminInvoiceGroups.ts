/**
 * @file adminInvoiceGroups.ts
 * @description Pure rules of the admin register: which group an invoice belongs
 * to, the dealer filter, sorting, paging and URL state. Checked offline by
 * `scripts/check-admin-invoice-groups.cjs`.
 */
import type { InvoiceDealer } from "../api/adminInvoiceRegister";
import type { Invoice } from "../types";

export const INVOICE_GROUPS = ["dealers", "general"] as const;
export type InvoiceGroup = (typeof INVOICE_GROUPS)[number];
export type InvoiceSort = "default" | "desc" | "asc";
export const INVOICE_PAGE_SIZE = 20;

export interface AdminInvoicesState {
  group: InvoiceGroup;
  /** Seller id; only meaningful in the dealers group. */
  dealerId: number | null;
  sort: InvoiceSort;
  page: number;
}

/**
 * A dealer invoice is one the DEALER SELLS on: self-billed (dealer to Miqwad) or
 * standalone (an admin picks the dealer as seller). Miqwad is the seller on
 * customer orders, tow orders and subscriptions, so those are general, even when
 * the customer bought a dealer's product (backend docs, Invoices §2).
 */
export function invoiceGroup(invoice: Invoice, dealerIds: ReadonlySet<number>): InvoiceGroup {
  const isSoldByDealer = invoice.sellerId !== null && dealerIds.has(invoice.sellerId);
  return invoice.isSelfBilled === true || isSoldByDealer ? "dealers" : "general";
}

export function splitInvoices(
  invoices: readonly Invoice[],
  dealers: readonly InvoiceDealer[],
): Record<InvoiceGroup, Invoice[]> {
  const dealerIds = new Set(dealers.map((dealer) => dealer.id));
  const groups: Record<InvoiceGroup, Invoice[]> = { dealers: [], general: [] };
  for (const invoice of invoices) groups[invoiceGroup(invoice, dealerIds)].push(invoice);
  return groups;
}

/** Dealers that have at least one invoice, by name, with their invoice count. */
export function dealersWithInvoices(
  dealerInvoices: readonly Invoice[],
  dealers: readonly InvoiceDealer[],
): (InvoiceDealer & { count: number })[] {
  const names = new Map(dealers.map((dealer) => [dealer.id, dealer.name]));
  const found = new Map<number, InvoiceDealer & { count: number }>();
  for (const invoice of dealerInvoices) {
    const id = invoice.sellerId;
    if (id === null) continue;
    const entry = found.get(id);
    if (entry) entry.count += 1;
    else
      found.set(id, {
        id,
        name: names.get(id) ?? invoice.facilityInformation?.name ?? null,
        count: 1,
      });
  }
  return [...found.values()].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "ar"));
}

/** Distinct provider names on the lines (a tow driver, a dealer…). */
export function invoiceProviderNames(invoice: Invoice): string[] {
  const names = (invoice.items ?? []).map((item) => item.providerName?.trim() ?? "");
  return [...new Set(names.filter(Boolean))];
}

/** Applies the dealer filter and sort; "default" keeps the server's newest-first order. */
export function visibleInvoices(
  groups: Record<InvoiceGroup, Invoice[]>,
  state: AdminInvoicesState,
): Invoice[] {
  const rows = groups[state.group].filter(
    (invoice) =>
      state.group !== "dealers" || state.dealerId === null || invoice.sellerId === state.dealerId,
  );
  if (state.sort === "default") return rows;
  const direction = state.sort === "desc" ? -1 : 1;
  return rows.sort((a, b) => direction * (a.totalPrice - b.totalPrice));
}

/** One page of rows; a page past the end shows the last one. */
export function invoicePage(rows: readonly Invoice[], page: number) {
  const totalPages = Math.max(1, Math.ceil(rows.length / INVOICE_PAGE_SIZE));
  const current = Math.min(page, totalPages);
  const start = (current - 1) * INVOICE_PAGE_SIZE;
  return { page: current, totalPages, rows: rows.slice(start, start + INVOICE_PAGE_SIZE) };
}

function positiveInt(value: string | null): number | null {
  if (!value || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Reads the view from the URL; anything invalid falls back to its default. */
export function readInvoicesState(params: URLSearchParams): AdminInvoicesState {
  const group: InvoiceGroup = params.get("tab") === "general" ? "general" : "dealers";
  const sort = params.get("sort");
  return {
    group,
    dealerId: group === "dealers" ? positiveInt(params.get("dealer")) : null,
    sort: sort === "asc" || sort === "desc" ? sort : "default",
    page: positiveInt(params.get("page")) ?? 1,
  };
}

/** The URL for a changed view. Any change other than the page returns to page 1. */
export function writeInvoicesState(
  state: AdminInvoicesState,
  change: Partial<AdminInvoicesState>,
): URLSearchParams {
  const next = { ...state, page: 1, ...change };
  const params = new URLSearchParams();
  if (next.group === "general") params.set("tab", "general");
  else if (next.dealerId !== null) params.set("dealer", String(next.dealerId));
  if (next.sort !== "default") params.set("sort", next.sort);
  if (next.page > 1) params.set("page", String(next.page));
  return params;
}
