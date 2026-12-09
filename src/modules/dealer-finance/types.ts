/**
 * Dealer Finance & Payouts domain types.
 *
 * Source: backend "Frontend Integration Guide: Dealer Finance & Payouts"
 * (December 2026, ADR-0074..0078): `/api/financial-accounts/{me|userId}` and
 * `/api/payouts`. Money is pre-VAT SAR with 2 decimals;
 * dates are UTC ISO-8601 strings and are converted only at display time.
 */

/**
 * Who is looking at the figures. A Dealer reads `/financial-accounts/me` and
 * never sends `dealerId`; an Admin reads `/financial-accounts/{dealerId}` and
 * sends `dealerId` on payouts.
 */
export type FinanceScope = { kind: "dealer" } | { kind: "admin"; dealerId: number };

/** `DealerSaleStatus` — numeric on the wire. */
export const DEALER_SALE_STATUS = {
  PendingDelivery: 1,
  Earned: 2,
  PaidOut: 3,
} as const;
export type DealerSaleStatus = (typeof DEALER_SALE_STATUS)[keyof typeof DEALER_SALE_STATUS];

/** `DealerTrendGrouping` — numeric on the wire. Week starts on Sunday. */
export const DEALER_TREND_GROUPING = { Day: 1, Week: 2, Month: 3 } as const;
export type DealerTrendGrouping =
  (typeof DEALER_TREND_GROUPING)[keyof typeof DEALER_TREND_GROUPING];

/** Shared optional filters for summary / sales / export / trend / top-products. */
export interface FinanceFilters {
  /** Inclusive whole day, `YYYY-MM-DD`. */
  from?: string;
  /** Inclusive whole day, `YYYY-MM-DD`. */
  to?: string;
  status?: DealerSaleStatus;
  providerServiceId?: number;
}

export interface FinancePage<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

/** `TopProductSort` — numeric on the wire. */
export const TOP_PRODUCT_SORT = { Earnings: 1, Sales: 2, Units: 3 } as const;
export type TopProductSort = (typeof TOP_PRODUCT_SORT)[keyof typeof TOP_PRODUCT_SORT];

/** Payout `status` — voided payouts stay in the list. */
export const PAYOUT_STATUS = { Paid: 1, Voided: 2 } as const;
export type PayoutStatus = (typeof PAYOUT_STATUS)[keyof typeof PAYOUT_STATUS];

/** Account transaction `type`. Earnings / voided payouts add; reversals / payouts subtract. */
export const ACCOUNT_TRANSACTION_TYPE = {
  Earning: 1,
  EarningReversed: 2,
  Payout: 3,
  PayoutVoided: 4,
} as const;
export type AccountTransactionType =
  (typeof ACCOUNT_TRANSACTION_TYPE)[keyof typeof ACCOUNT_TRANSACTION_TYPE];

export interface DealerBalance {
  dealerId: number;
  totalEarned: number;
  totalPaidOut: number;
  balanceDue: number;
  pendingDelivery: number;
  oldestUnpaidSince: string | null;
  lastPayoutAt: string | null;
  lastPayoutAmount: number | null;
}

export interface FinanceTotals {
  sales: number;
  miqwadFee: number;
  yourEarnings: number;
  pendingDelivery: number;
  earned: number;
  paidOut: number;
  balanceDue: number;
  orders: number;
  /** Orders the customer has received; `null` if the server omits it. */
  completedOrders: number | null;
  units: number;
}

export interface FinanceSummary {
  dealerId: number;
  currentCommercialRate: number | null;
  totals: FinanceTotals;
}

export interface DealerSaleLine {
  orderItemId: number;
  orderId: number;
  orderNumber: string | null;
  saleDate: string;
  providerServiceId: number | null;
  productName: string | null;
  quantity: number;
  saleAmount: number;
  miqwadFee: number;
  yourEarning: number;
  paidOutAmount: number;
  status: DealerSaleStatus;
}

export interface DealerSalesResult {
  sales: FinancePage<DealerSaleLine>;
  totals: FinanceTotals;
}

export interface DealerSaleLineDetail extends DealerSaleLine {
  yourUnitPrice: number;
  yourPriceTotal: number;
  commercialRate: number;
  markedUpUnitPrice: number;
  markupAmount: number;
  discountName: string | null;
  yourDiscount: number;
  couponDiscount: number;
}

export interface FinanceTrendPoint {
  periodStart: string;
  sales: number;
  earned: number;
  pendingDelivery: number;
  units: number;
}

export interface FinanceTopProduct {
  providerServiceId: number;
  productName: string | null;
  units: number;
  sales: number;
  yourEarnings: number;
}

export interface StatementEarning {
  orderItemId: number;
  orderNumber: string | null;
  productName: string | null;
  quantity: number;
  receivedAt: string;
  saleAmount: number;
  miqwadFee: number;
  yourEarning: number;
}

export interface StatementPayout {
  payoutId: number;
  paidAt: string;
  reference: string | null;
  amount: number;
}

/** A received sale moved back (e.g. to Shipped) in this month. Amount is positive. */
export interface StatementReversal {
  orderItemId: number;
  orderNumber: string | null;
  productName: string | null;
  reversedAt: string;
  amount: number;
  reason: string | null;
}

/** A payout voided in this month (it stays under the month it was paid). */
export interface StatementVoidedPayout {
  payoutId: number;
  reference: string | null;
  paidAt: string;
  voidedAt: string;
  amount: number;
  reason: string | null;
}

export interface DealerStatement {
  dealerId: number;
  periodStart: string;
  /** Exclusive: the statement's last day is `periodEnd − 1 day`. */
  periodEnd: string;
  openingBalance: number;
  earnings: StatementEarning[];
  totalEarnings: number;
  payouts: StatementPayout[];
  totalPayouts: number;
  reversals: StatementReversal[];
  totalReversals: number;
  voidedPayouts: StatementVoidedPayout[];
  totalVoidedPayouts: number;
  closingBalance: number;
  pendingDeliveryAtMonthEnd: number;
}

export interface DealerToPay {
  dealerId: number;
  dealerName: string | null;
  balanceDue: number;
  pendingDelivery: number;
  unpaid0To30Days: number;
  unpaid31To60Days: number;
  unpaid61To90Days: number;
  unpaidOver90Days: number;
  oldestUnpaidSince: string | null;
}

export interface DealerPayout {
  id: number;
  dealerId: number;
  amount: number;
  paidAt: string;
  reference: string | null;
  notes: string | null;
  settledLines: number;
  receiptUrl: string | null;
  createdAt: string;
  status: PayoutStatus;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface PayoutAllocation {
  orderItemId: number;
  orderId: number;
  orderNumber: string | null;
  productName: string | null;
  receivedAt: string;
  lineEarning: number;
  amount: number;
}

export interface DealerPayoutDetail extends DealerPayout {
  allocations: PayoutAllocation[];
}

export interface CreatePayoutInput {
  dealerId: number;
  /** Already validated: > 0, at most 2 decimals. */
  amount: number;
  /** Instant of the bank transfer (not in the future). */
  paidAt: Date;
  reference: string;
  notes?: string;
  receipt?: File;
}

export interface PayoutListParams {
  from?: string;
  to?: string;
  pageNumber: number;
  pageSize: number;
}

export interface AccountTransaction {
  id: number;
  type: AccountTransactionType;
  /** Signed: + for earnings / voided payouts, − for reversals / payouts. */
  amount: number;
  /** Account balance right after this row, counting every transaction. */
  balanceAfter: number;
  effectiveAt: string;
  orderItemId: number | null;
  orderNumber: string | null;
  productName: string | null;
  payoutId: number | null;
  payoutReference: string | null;
  reversesEntryId: number | null;
  reason: string | null;
}

export interface TransactionListParams {
  from?: string;
  to?: string;
  type?: AccountTransactionType;
  pageNumber: number;
  pageSize: number;
}

export interface FileDownload {
  blob: Blob;
  fileName: string | null;
}
