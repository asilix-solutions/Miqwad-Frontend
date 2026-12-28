/**
 * Domain shapes for the admin Warehouse page (`/api/warehouse`, read-only).
 * Stock on hand is `ProviderService.Quantity`; issuing an invoice lowers it.
 */

/** Wire enum: 1 InStock, 2 LowStock, 3 OutOfStock. */
export const STOCK_STATUS = { inStock: 1, lowStock: 2, outOfStock: 3 } as const;
export type StockStatusCode = (typeof STOCK_STATUS)[keyof typeof STOCK_STATUS];
/** URL / UI name of a stock status. */
export type StockStatusKey = keyof typeof STOCK_STATUS;

export interface WarehousePage<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/** Products per stock status. */
export type StockCounts = Record<StockStatusKey, number>;

export interface WarehouseStockItem {
  providerServiceId: number;
  serviceId: number;
  serviceName: string | null;
  dealerId: number;
  dealerName: string | null;
  quantity: number;
  price: number;
  stockValue: number;
  stockStatus: StockStatusCode;
  isActive: boolean;
  createdAt: string;
  updatedAt: string | null;
  currency: string;
}

export interface StockCountsParams {
  dealerId?: number;
  lowStockThreshold?: number;
}

export interface WarehouseStockParams {
  search?: string;
  dealerId?: number;
  serviceId?: number;
  isActive?: boolean;
  stockStatus?: StockStatusCode;
  lowStockThreshold?: number;
  pageNumber: number;
  pageSize: number;
}

export type WarehouseActiveFilter = "active" | "inactive";

/** Everything the page keeps in the URL. */
export interface WarehouseViewState {
  threshold: number;
  dealerId: number | null;
  search: string;
  status: StockStatusKey | null;
  active: WarehouseActiveFilter | null;
  page: number;
  pageSize: number;
}
