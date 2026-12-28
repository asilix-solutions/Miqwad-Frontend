/**
 * Transport + adapter for the admin Warehouse API (`/api/warehouse`).
 * Admin only and read-only (GET). The shared axios interceptor adds
 * `Authorization` and `Accept-Language` (the backend localises `message` /
 * `errors[]`). Responses are validated here so components only see `../types`.
 */
import { z } from "zod";
import { apiClient } from "@shared/lib/axios";
import { parse } from "@modules/dealer-finance/api/dealerFinanceApi";
import {
  STOCK_STATUS,
  type StockCounts,
  type StockCountsParams,
  type StockStatusCode,
  type WarehousePage,
  type WarehouseStockItem,
  type WarehouseStockParams,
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

export const warehouseApi = {
  /**
   * Products per stock status. The backend no longer has a summary endpoint, so
   * each count is the `totalCount` of the stock list filtered by that status.
   */
  async counts(params: StockCountsParams, signal?: AbortSignal): Promise<StockCounts> {
    const countOf = async (stockStatus: StockStatusCode) =>
      (await warehouseApi.stock({ ...params, stockStatus, pageNumber: 1, pageSize: 1 }, signal))
        .totalCount;
    const [inStock, lowStock, outOfStock] = await Promise.all([
      countOf(STOCK_STATUS.inStock),
      countOf(STOCK_STATUS.lowStock),
      countOf(STOCK_STATUS.outOfStock),
    ]);
    return { inStock, lowStock, outOfStock };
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
};
