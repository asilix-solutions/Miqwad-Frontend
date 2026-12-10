/**
 * Silent queries for the admin Suppliers page. Keys live under
 * `dealerFinanceKeys.all`, so a recorded or voided payout (which invalidates
 * that root) refreshes these figures too.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { AppError } from "@shared/types/api";
import { suppliersApi } from "../api/suppliersApi";
import type { SuppliersQueryParams } from "../types";
import { dealerFinanceKeys } from "./useDealerFinanceQueries";

function useSuppliersKey() {
  const userId = useAppSelector((state) => state.auth.user?.id);
  return dealerFinanceKeys.suppliers(userId);
}

/** Retry once on network/5xx only; a 4xx (bad filter, 403, 404) will not change. */
export function retryTransient(failureCount: number, error: unknown): boolean {
  if (error instanceof AppError && error.status !== undefined && error.status < 500) return false;
  return failureCount < 1;
}

export function useSuppliersSummaryQuery() {
  const key = useSuppliersKey();
  return useQuery({
    queryKey: [...key, "summary"],
    queryFn: ({ signal }) => suppliersApi.summary(signal),
    retry: retryTransient,
  });
}

export function useSuppliersListQuery(params: SuppliersQueryParams) {
  const key = useSuppliersKey();
  return useQuery({
    queryKey: [...key, "list", params],
    queryFn: ({ signal }) => suppliersApi.list(params, signal),
    placeholderData: keepPreviousData,
    retry: retryTransient,
  });
}

export function useSupplierDetailsQuery(supplierId: number | null) {
  const key = useSuppliersKey();
  return useQuery({
    queryKey: [...key, "details", supplierId],
    queryFn: ({ signal }) => suppliersApi.details(supplierId ?? 0, signal),
    enabled: supplierId !== null,
    retry: retryTransient,
  });
}
