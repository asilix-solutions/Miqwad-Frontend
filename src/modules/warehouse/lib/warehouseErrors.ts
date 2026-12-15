import { AppError } from "@shared/types/api";
import { FINANCE_CONTRACT_ERROR } from "@modules/dealer-finance/api/dealerFinanceApi";

/** i18n key for the generic part of a warehouse error. */
export function warehouseErrorKey(error: unknown): string {
  if (error instanceof AppError) {
    if (error.code === FINANCE_CONTRACT_ERROR) return "warehouse.errors.contract";
    if (error.status === 401 || error.status === 403) return "warehouse.errors.forbidden";
    if (error.status === 404) return "warehouse.errors.serviceUnavailable";
    if (error.status === 400) return "warehouse.errors.invalid";
  }
  return "warehouse.errors.generic";
}

export function isForbidden(error: unknown): boolean {
  return error instanceof AppError && (error.status === 401 || error.status === 403);
}
