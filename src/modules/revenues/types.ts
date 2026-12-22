/** Admin revenues domain types. Source: `GET /api/Incomes` (Swagger, 2026-12-22). */
import type { FinancePage } from "@modules/dealer-finance/types";

export interface IncomeRow {
  id: number;
  /** Free text written by the server; the only description a row carries. */
  note: string | null;
  amount: number;
  discount: number;
  netProfit: number;
}

export interface IncomesResult {
  /** The period the server says it applied; `null` = none. */
  from: string | null;
  to: string | null;
  page: FinancePage<IncomeRow>;
  /** Server totals: never summed on the client, a page is not the whole set. */
  totalAmount: number;
  totalDiscount: number;
  totalNetProfit: number;
}

export interface IncomesParams {
  /** UTC instants (ISO). */
  fromDate?: string;
  toDate?: string;
  pageNumber: number;
  pageSize: number;
}

/** What the URL holds. Days are inclusive local calendar days, `YYYY-MM-DD`. */
export interface RevenuesViewState {
  from: string | null;
  to: string | null;
  page: number;
  pageSize: number;
}

export type RevenuePeriod = "all" | "thisMonth" | "lastMonth" | "custom";
