import { couponUtcDate } from "./couponPresentation";
import type { CouponsListParams, CouponSort } from "../types";

export interface CouponFiltersValue {
  mode: "all" | "code" | "enabled" | "disabled";
  code: string;
  fromDate: string;
  toDate: string;
  sortBy: CouponSort;
  sortDescending: boolean;
}
export const defaultCouponFilters: CouponFiltersValue = {
  mode: "all",
  code: "",
  fromDate: "",
  toDate: "",
  sortBy: "createdAt",
  sortDescending: true,
};
export function couponFiltersParams(
  value: CouponFiltersValue,
): Omit<CouponsListParams, "page" | "pageSize"> {
  return {
    ...(value.mode === "code" && value.code.trim()
      ? { filter: { by: "code" as const, value: value.code.trim() } }
      : value.mode === "enabled" || value.mode === "disabled"
        ? {
            filter: {
              by: "isActive" as const,
              value: value.mode === "enabled" ? ("true" as const) : ("false" as const),
            },
          }
        : {}),
    fromDate: value.fromDate ? couponUtcDate(value.fromDate) : undefined,
    toDate: value.toDate ? couponUtcDate(value.toDate) : undefined,
    sortBy: value.sortBy,
    sortDescending: value.sortDescending,
  };
}
