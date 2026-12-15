/**
 * Transport + adapter for the admin Warehouse API (`/api/warehouse`).
 * Admin only and read-only (GET). The shared axios interceptor adds
 * `Authorization` and `Accept-Language` (the backend localises `message` /
 * `errors[]`). Responses are validated here so components only see `../types`.
 */
import { z } from "zod";
import { apiClient } from "@shared/lib/axios";
import { parse } from "@modules/dealer-finance/api/dealerFinanceApi";
import type {
  WarehouseDealerStock,
  WarehouseDealersParams,
  WarehousePage,
  WarehouseStockItem,
  WarehouseStockParams,
  WarehouseSummary,
  WarehouseSummaryParams,
} from "../types";

export const WAREHOUSE_SEARCH_MAX = 100;
export const WAREHOUSE_PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;
export const LOW_STOCK_THRESHOLD_MAX = 1_000_000;

const id = z.number().int().positive();
const money = z.number().finite();
// Quantities can go negative on the server (stock status treats ≤ 0 as out of stock).
const quantity = z.number().int();
const count = z.number().int().nonnegative();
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
  dealers: count,
  items: count,
  totalQuantity: quantity,
  stockValue: money,
  inStockItems: count,
  lowStockItems: count,
  outOfStockItems: count,
  lowStockThreshold: count,
  currency,
});

const stockItemSchema = z.object({
  providerServiceId: id,
  serviceId: id,
  serviceName: text,
  dealerId: id,
  dealerName: text,
  quantity,
  price: money,
  stockValue: money,
  stockStatus: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  isActive: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value || null),
  currency,
});

const dealerStockSchema = z.object({
  dealerId: id,
  dealerName: text,
  phoneNumber: text,
  isActive: z.boolean(),
  items: count,
  totalQuantity: quantity,
  stockValue: money,
  lowStockItems: count,
  outOfStockItems: count,
  currency,
});

function pageSchema<T extends z.ZodType>(item: T) {
  return z.object({
    items: z
      .array(item)
      .nullable()
      .transform((items) => items ?? []),
    pageNumber: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    totalCount: count,
    totalPages: count,
  });
}

const stockPageSchema = pageSchema(stockItemSchema);
const dealersPageSchema = pageSchema(dealerStockSchema);

function cleanSearch(value: string | undefined): string | undefined {
  return value?.trim().slice(0, WAREHOUSE_SEARCH_MAX) || undefined;
}

/** Only the filters that are set reach the server; "all" is an omitted key. */
export function warehouseStockParams(params: WarehouseStockParams): Record<string, unknown> {
  return {
    search: cleanSearch(params.search),
    dealerId: params.dealerId,
    serviceId: params.serviceId,
    isActive: params.isActive,
    stockStatus: params.stockStatus,
    lowStockThreshold: params.lowStockThreshold,
    pageNumber: params.pageNumber,
    pageSize: params.pageSize,
  };
}

export function warehouseDealersParams(params: WarehouseDealersParams): Record<string, unknown> {
  return {
    search: cleanSearch(params.search),
    lowStockThreshold: params.lowStockThreshold,
    pageNumber: params.pageNumber,
    pageSize: params.pageSize,
  };
}

export const warehouseApi = {
  async summary(params: WarehouseSummaryParams, signal?: AbortSignal): Promise<WarehouseSummary> {
    const { data } = await apiClient.get<unknown>("/warehouse/summary", {
      params: { dealerId: params.dealerId, lowStockThreshold: params.lowStockThreshold },
      signal,
    });
    return parse(summarySchema, data);
  },

  async stock(
    params: WarehouseStockParams,
    signal?: AbortSignal,
  ): Promise<WarehousePage<WarehouseStockItem>> {
    const { data } = await apiClient.get<unknown>("/warehouse/stock", {
      params: warehouseStockParams(params),
      signal,
    });
    return parse(stockPageSchema, data);
  },

  async dealers(
    params: WarehouseDealersParams,
    signal?: AbortSignal,
  ): Promise<WarehousePage<WarehouseDealerStock>> {
    const { data } = await apiClient.get<unknown>("/warehouse/dealers", {
      params: warehouseDealersParams(params),
      signal,
    });
    return parse(dealersPageSchema, data);
  },
};
