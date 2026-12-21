/**
 * @file useDealerInvoicesQueries.ts
 * @description Dealer invoice server state. Same transport as the admin
 * register (`GET /api/Invoices`, scoped by the dealer's JWT like `/api/Orders`),
 * under its own key so a cached admin register can never leak into the dealer view.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { invoicesApi } from "../api/invoicesApi";
import { invoiceKeys } from "./useInvoicesQueries";

export const dealerInvoiceKeys = {
  all: [...invoiceKeys.all, "dealer"] as const,
  list: (pageNumber: number, pageSize: number) =>
    [...dealerInvoiceKeys.all, "list", { pageNumber, pageSize }] as const,
  detail: (id: string) => [...dealerInvoiceKeys.all, "detail", id] as const,
};

export function useDealerInvoices(pageNumber: number, pageSize: number) {
  return useQuery({
    queryKey: dealerInvoiceKeys.list(pageNumber, pageSize),
    queryFn: () => invoicesApi.list({ pageNumber, pageSize }),
    placeholderData: keepPreviousData,
  });
}

export function useDealerInvoice(id: string) {
  return useQuery({
    queryKey: dealerInvoiceKeys.detail(id),
    queryFn: () => invoicesApi.get(id),
    enabled: /^[1-9]\d*$/.test(id),
  });
}
