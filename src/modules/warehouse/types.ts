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

export interface WarehouseSummary {
  dealers: number;
  items: number;
  totalQuantity: number;
  stockValue: number;
  inStockItems: number;
  lowStockItems: number;
  outOfStockItems: number;
  lowStockThreshold: number;
  currency: string;
}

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

export interface WarehouseDealerStock {
  dealerId: number;
  dealerName: string | null;
  phoneNumber: string | null;
  isActive: boolean;
  items: number;
  totalQuantity: number;
  stockValue: number;
  lowStockItems: number;
  outOfStockItems: number;
  currency: string;
}

export interface WarehouseSummaryParams {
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

export interface WarehouseDealersParams {
  search?: string;
  lowStockThreshold?: number;
  pageNumber: number;
  pageSize: number;
}

export type WarehouseTab = "stock" | "dealers";
export type WarehouseActiveFilter = "active" | "inactive";

/** Everything the page keeps in the URL. */
export interface WarehouseViewState {
  tab: WarehouseTab;
  threshold: number;
  dealerId: number | null;
  search: string;
  status: StockStatusKey | null;
  active: WarehouseActiveFilter | null;
  page: number;
  pageSize: number;
  dealerSearch: string;
  dealerPage: number;
  dealerPageSize: number;
}
