/**
 * Admin revenues domain types. Source: `GET /api/Incomes` (Swagger and the
 * backend documentation, 2026-12-22): one total per category, not single records.
 */

/** `IncomeCategory`: numeric on the wire; names come from the backend docs. */
export const INCOME_CATEGORY = { Sales: 1, Subscriptions: 2, Services: 3, Other: 4 } as const;
export type IncomeCategory = (typeof INCOME_CATEGORY)[keyof typeof INCOME_CATEGORY];

export interface IncomeRow {
  id: number;
  /** Free text written by the server. */
  note: string | null;
  amount: number;
  discount: number;
  /** Sales: Miqwad's share. Other categories: the amount before VAT. */
  netProfit: number;
}

export interface IncomesResult {
  /** The period the server says it applied; `null` = none. */
  from: string | null;
  to: string | null;
  rows: IncomeRow[];
  totalAmount: number;
  totalDiscount: number;
  totalNetProfit: number;
}

export interface IncomesParams {
  /** UTC instants (ISO). */
  fromDate?: string;
  toDate?: string;
  /** Sent as repeated `categories` keys; missing = every category. */
  categories?: IncomeCategory[];
}

/** What the URL holds. Days are inclusive local calendar days, `YYYY-MM-DD`. */
export interface RevenuesViewState {
  from: string | null;
  to: string | null;
  /** Empty = every category. */
  categories: IncomeCategory[];
}

export type RevenuePeriod = "all" | "today" | "thisMonth" | "lastMonth" | "thisYear" | "custom";
