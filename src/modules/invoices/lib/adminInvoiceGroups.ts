/**
 * @file adminInvoiceGroups.ts
 * @description Pure rules of the admin register: which group an invoice belongs
 * to, the seller and buyer filters, sorting, paging and URL state. Checked offline by
 * `scripts/check-admin-invoice-groups.cjs`.
 */
import type { InvoiceDealer } from "../api/adminInvoiceRegister";
import type { Invoice, InvoicePartyFilter } from "../types";

export const INVOICE_GROUPS = ["dealers", "general"] as const;
export type InvoiceGroup = (typeof INVOICE_GROUPS)[number];
export type InvoiceSort = "default" | "desc" | "asc";
export const INVOICE_PAGE_SIZE = 20;

export interface AdminInvoicesState {
  group: InvoiceGroup;
  /** Seller id; only in the dealers group. */
  dealerId: number | null;
  /** Buyer id; only in the general group. */
  buyerId: number | null;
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

export interface InvoiceParty extends InvoiceDealer {
  count: number;
}

function countParties(
  invoices: readonly Invoice[],
  party: (invoice: Invoice) => { id: number | null; name: string | null | undefined },
): InvoiceParty[] {
  const found = new Map<number, InvoiceParty>();
  for (const invoice of invoices) {
    const { id, name } = party(invoice);
    if (id === null) continue;
    const entry = found.get(id);
    if (entry) {
      entry.count += 1;
      entry.name ??= name?.trim() || null;
    } else found.set(id, { id, name: name?.trim() || null, count: 1 });
  }
  return [...found.values()].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "", "ar"));
}

/** Dealers that have at least one invoice, by name, with their invoice count. */
export function dealersWithInvoices(
  dealerInvoices: readonly Invoice[],
  dealers: readonly InvoiceDealer[],
): InvoiceParty[] {
  const names = new Map(dealers.map((dealer) => [dealer.id, dealer.name]));
  return countParties(dealerInvoices, ({ sellerId, facilityInformation }) => ({
    id: sellerId,
    name: (sellerId !== null && names.get(sellerId)) || facilityInformation?.name,
  }));
}

/** Buyers (customers, subscribers) that have at least one invoice, by name. */
export function buyersWithInvoices(generalInvoices: readonly Invoice[]): InvoiceParty[] {
  return countParties(generalInvoices, ({ buyerId, customerName }) => ({
    id: buyerId,
    name: customerName,
  }));
}

/** The one server filter the view needs, if any. */
export function toPartyFilter(state: AdminInvoicesState): InvoicePartyFilter | undefined {
  if (state.dealerId !== null) return { by: "sellerId", id: state.dealerId };
  if (state.buyerId !== null) return { by: "buyerId", id: state.buyerId };
  return undefined;
}

/** Distinct provider names on the lines (a tow driver, a dealer…). */
export function invoiceProviderNames(invoice: Invoice): string[] {
  const names = (invoice.items ?? []).map((item) => item.providerName?.trim() ?? "");
  return [...new Set(names.filter(Boolean))];
}

/** A sorted copy; "default" keeps the server's newest-first order. */
export function sortInvoices(rows: readonly Invoice[], sort: InvoiceSort): Invoice[] {
  if (sort === "default") return [...rows];
  const direction = sort === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => direction * (a.totalPrice - b.totalPrice));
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
    buyerId: group === "general" ? positiveInt(params.get("buyer")) : null,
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
  if (next.group === "general") {
    params.set("tab", "general");
    if (next.buyerId !== null) params.set("buyer", String(next.buyerId));
  } else if (next.dealerId !== null) params.set("dealer", String(next.dealerId));
  if (next.sort !== "default") params.set("sort", next.sort);
  if (next.page > 1) params.set("page", String(next.page));
  return params;
}
