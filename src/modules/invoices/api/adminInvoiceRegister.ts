/**
 * @file adminInvoiceRegister.ts
 * @description Everything the admin register needs to split invoices by seller.
 *
 * `GET /api/Invoices` documents no seller or self-billed filter (an unknown
 * `FilterBy` answers 400), and filtering one server page at a time would give
 * wrong counts and half-empty pages. So the whole register is read, newest first.
 * TODO(backend): replace with server paging once a "seller is a dealer" filter exists.
 */
import { suppliersApi } from "@modules/dealer-finance/api/suppliersApi";
import type { Invoice } from "../types";
import { invoicesApi } from "./invoicesApi";

/** Largest page the API accepts. */
export const REGISTER_PAGE_SIZE = 100;
/** Same ceiling as the finance exports; older invoices are left out beyond it. */
export const MAX_REGISTER_INVOICES = 10_000;
const PARALLEL_PAGES = 4;

export interface InvoiceDealer {
  id: number;
  name: string | null;
}
export interface AdminInvoiceRegister {
  invoices: Invoice[];
  dealers: InvoiceDealer[];
  /** Invoices on the server, which is more than `invoices.length` when truncated. */
  serverTotal: number;
  isTruncated: boolean;
}

/** Reads up to `maxPages` pages, a few at a time, keeping the server's order. */
async function readPages<T extends { id: number }>(
  readPage: (pageNumber: number) => Promise<{ items: T[]; totalPages: number; total: number }>,
  maxPages: number,
): Promise<{ items: T[]; total: number; isTruncated: boolean }> {
  const first = await readPage(1);
  const lastPage = Math.min(first.totalPages, maxPages);
  // Keyed by id: a record created while reading shifts rows onto the next page.
  const byId = new Map(first.items.map((item) => [item.id, item]));
  for (let start = 2; start <= lastPage; start += PARALLEL_PAGES) {
    const size = Math.min(PARALLEL_PAGES, lastPage - start + 1);
    const pages = await Promise.all(
      Array.from({ length: size }, (_, index) => readPage(start + index)),
    );
    for (const page of pages) for (const item of page.items) byId.set(item.id, item);
  }
  return {
    items: [...byId.values()],
    total: first.total,
    isTruncated: first.totalPages > maxPages,
  };
}

export async function fetchAdminInvoiceRegister(
  signal?: AbortSignal,
): Promise<AdminInvoiceRegister> {
  const [invoices, dealers] = await Promise.all([
    readPages(
      (pageNumber) => invoicesApi.list({ pageNumber, pageSize: REGISTER_PAGE_SIZE }, signal),
      MAX_REGISTER_INVOICES / REGISTER_PAGE_SIZE,
    ),
    readPages(async (pageNumber) => {
      const page = await suppliersApi.list({ pageNumber, pageSize: REGISTER_PAGE_SIZE }, signal);
      return { items: page.items, totalPages: page.totalPages, total: page.totalCount };
    }, Infinity),
  ]);
  return {
    invoices: invoices.items,
    dealers: dealers.items.map(({ id, name }) => ({ id, name })),
    serverTotal: invoices.total,
    isTruncated: invoices.isTruncated,
  };
}
