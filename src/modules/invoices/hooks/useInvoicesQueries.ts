/**
 * @file useInvoicesQueries.ts
 * @description Invoice server state; no mutations or duplicate client store.
 */
import { useQuery } from "@tanstack/react-query";
import { retryTransient } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { fetchAdminInvoiceRegister, fetchInvoiceDealers } from "../api/adminInvoiceRegister";
import { invoicesApi } from "../api/invoicesApi";
import type { InvoicePartyFilter } from "../types";

export const invoiceKeys = {
  all: ["invoices"] as const,
  adminRegister: (filter?: InvoicePartyFilter) =>
    [...invoiceKeys.all, "admin-register", filter ?? "all"] as const,
  dealers: () => [...invoiceKeys.all, "register-dealers"] as const,
  detail: (id: string) => [...invoiceKeys.all, "detail", id] as const,
};
/** The whole register; tabs, sorting and paging never refetch. */
export function useAdminInvoiceRegister() {
  return useQuery({
    queryKey: invoiceKeys.adminRegister(),
    queryFn: ({ signal }) => fetchAdminInvoiceRegister(undefined, signal),
    staleTime: 60_000,
    retry: retryTransient,
  });
}
/** One seller's or buyer's invoices, filtered by the server; idle without a filter. */
export function usePartyInvoices(filter: InvoicePartyFilter | undefined) {
  return useQuery({
    queryKey: invoiceKeys.adminRegister(filter),
    queryFn: ({ signal }) => fetchAdminInvoiceRegister(filter, signal),
    enabled: filter !== undefined,
    staleTime: 60_000,
    retry: retryTransient,
  });
}
export function useInvoiceDealers() {
  return useQuery({
    queryKey: invoiceKeys.dealers(),
    queryFn: ({ signal }) => fetchInvoiceDealers(signal),
    staleTime: 60_000,
    retry: retryTransient,
  });
}
export function useInvoice(id: string) {
  return useQuery({
    queryKey: invoiceKeys.detail(id),
    queryFn: () => invoicesApi.get(id),
    enabled: /^[1-9]\d*$/.test(id),
  });
}
