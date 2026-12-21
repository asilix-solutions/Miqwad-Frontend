/**
 * Transport + adapter for the admin Suppliers API (`/api/suppliers`).
 * Admin only; the shared axios interceptor adds `Authorization` and
 * `Accept-Language` (the backend localises `message` / `errors[]`).
 * Responses are validated here so components only see `../types` shapes.
 */
import { z } from "zod";
import { apiClient } from "@shared/lib/axios";
import { adaptProviderService } from "@shared/provider-services/lib/providerServiceAdapter";
import type { RawProviderService } from "@shared/provider-services/api/providerServicesApi";
import { parse } from "./dealerFinanceApi";
import type {
  FinancePage,
  SupplierDetails,
  SupplierListItem,
  SuppliersQueryParams,
  SuppliersSummary,
} from "../types";

export const SUPPLIER_SEARCH_MAX = 100;
export const SUPPLIER_PAGE_SIZES = [10, 25, 50, 100] as const;

const id = z.number().int().positive();
const money = z.number().finite();
const count = z.number().int().nonnegative();
const isoDate = z.string().min(1);
const text = z
  .string()
  .nullable()
  .optional()
  .transform((value) => (value?.trim() ? value : null));
const currency = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value?.trim() || "SAR");

const summarySchema = z.object({
  totalOutstandingPayables: money,
  purchasesThisMonth: money,
  paymentsThisMonth: money,
  unpaidSales: count,
  monthStart: isoDate,
  monthEnd: isoDate,
  currency,
  // Added 2026-12-10; tolerated as missing on older builds (card shows "—").
  suppliersWithoutCommercialRate: count
    .nullable()
    .optional()
    .transform((value) => value ?? null),
});

const listItemSchema = z.object({
  id,
  name: text,
  phoneNumber: text,
  email: text,
  isActive: z.boolean(),
  totalPurchases: money,
  totalPaid: money,
  currency,
  // Active Miqwad percentage; null = none (0% at checkout). Missing key = older build.
  commercialRate: z
    .number()
    .finite()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .transform((value): number | null | undefined => value),
});

// Balance and aging exist only on `GET /suppliers/{id}` (removed from list rows 2026-12-15).
const detailsSchema = listItemSchema.extend({
  outstandingBalance: money,
  unpaid0To30Days: money,
  unpaid31To60Days: money,
  unpaid61To90Days: money,
  unpaidOver90Days: money,
  fullName: text,
  companyName: text,
  vatNumber: text,
  commercialRegister: text,
  address: text,
  city: text,
  pendingDelivery: money,
  oldestUnpaidSince: isoDate
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  // Added 2026-12-21: the dealer's products (`ProviderServiceResponseDto[]`).
  // Missing key = older build → null; rows go through the shared adapter.
  providerServices: z
    .array(z.custom<RawProviderService>((row) => typeof row === "object" && row !== null))
    .nullable()
    .optional()
    .transform((rows) => (rows ? rows.map(adaptProviderService) : null)),
});

const pageSchema = z.object({
  items: z
    .array(listItemSchema)
    .nullable()
    .transform((items) => items ?? []),
  pageNumber: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalCount: count,
  totalPages: count,
});

/** Only the filters that are set reach the server; "all" is an omitted key. */
export function supplierListParams(params: SuppliersQueryParams): Record<string, unknown> {
  const search = params.search?.trim().slice(0, SUPPLIER_SEARCH_MAX);
  return {
    search: search || undefined,
    isActive: params.isActive,
    hasOutstandingBalance: params.hasOutstandingBalance,
    hasCommercialRate: params.hasCommercialRate,
    pageNumber: params.pageNumber,
    pageSize: params.pageSize,
  };
}

export const suppliersApi = {
  async summary(signal?: AbortSignal): Promise<SuppliersSummary> {
    const { data } = await apiClient.get<unknown>("/suppliers/summary", { signal });
    return parse(summarySchema, data);
  },

  async list(
    params: SuppliersQueryParams,
    signal?: AbortSignal,
  ): Promise<FinancePage<SupplierListItem>> {
    const { data } = await apiClient.get<unknown>("/suppliers", {
      params: supplierListParams(params),
      signal,
    });
    return parse(pageSchema, data);
  },

  async details(supplierId: number, signal?: AbortSignal): Promise<SupplierDetails> {
    const { data } = await apiClient.get<unknown>(`/suppliers/${id.parse(supplierId)}`, {
      signal,
    });
    return parse(detailsSchema, data);
  },
};
