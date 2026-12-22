/**
 * @file useInvoicesQueries.ts
 * @description Invoice server state; no mutations or duplicate client store.
 */
import { useQuery } from "@tanstack/react-query";
import { retryTransient } from "@modules/dealer-finance/hooks/useSuppliersQueries";
import { fetchAdminInvoiceRegister } from "../api/adminInvoiceRegister";
import { invoicesApi } from "../api/invoicesApi";

export const invoiceKeys = {
  all: ["invoices"] as const,
  adminRegister: () => [...invoiceKeys.all, "admin-register"] as const,
  detail: (id: string) => [...invoiceKeys.all, "detail", id] as const,
};
/** The whole register plus the dealers; tabs, filters and paging never refetch. */
export function useAdminInvoiceRegister() {
  return useQuery({
    queryKey: invoiceKeys.adminRegister(),
    queryFn: ({ signal }) => fetchAdminInvoiceRegister(signal),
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
