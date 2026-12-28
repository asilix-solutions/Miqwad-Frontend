import type { UseQueryResult } from "@tanstack/react-query";
import { AppError } from "@shared/types/api";
import type { DealerSaleLineDetail } from "../types";

export interface OrderSalesTotals {
  saleAmount: number;
  miqwadFee: number;
  yourEarning: number;
}

export interface OrderSalesResult {
  /** `null` while loading, on error, or when no line of the order is the dealer's sale. */
  totals: OrderSalesTotals | null;
  isPending: boolean;
  /** First real failure. A 404 is not one: that line is not this dealer's sale. */
  error: Error | null;
  retry: () => void;
}

const roundMoney = (value: number) => Math.round(value * 100) / 100;

function isNotDealerSale(error: Error | null): boolean {
  return error instanceof AppError && error.status === 404;
}

/**
 * Sums the lines the backend returned. Dealers can open orders holding other
 * dealers' products and unpaid orders; the backend answers 404 for those lines.
 * Any other failure hides the totals, so a partial sum is never shown.
 */
export function combineOrderSales(
  results: UseQueryResult<DealerSaleLineDetail, Error>[],
): OrderSalesResult {
  const failed = results.filter((result) => result.isError && !isNotDealerSale(result.error));
  const isPending = results.some((result) => result.isPending);
  const lines = results.flatMap((result) => (result.isSuccess ? [result.data] : []));
  const sum = (pick: (line: DealerSaleLineDetail) => number) =>
    roundMoney(lines.reduce((total, line) => total + pick(line), 0));
  return {
    totals:
      isPending || failed.length > 0 || lines.length === 0
        ? null
        : {
            saleAmount: sum((line) => line.saleAmount),
            miqwadFee: sum((line) => line.miqwadFee),
            yourEarning: sum((line) => line.yourEarning),
          },
    isPending,
    error: failed[0]?.error ?? null,
    retry: () => failed.forEach((result) => void result.refetch()),
  };
}
