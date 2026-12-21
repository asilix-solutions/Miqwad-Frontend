import type { ProviderService } from "@shared/provider-services/types";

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
  /** Any of these sale statuses; empty / missing = every status. */
  statuses?: readonly DealerSaleStatus[];
  providerServiceId?: number;
}

/**
 * One request's filters as the backend accepts them. `statuses` is sent as
 * repeated `Statuses` keys (backend list-filter update, 2026-12-14); empty or
 * missing = no status filter.
 */
export interface FinanceWireFilters {
  from?: string;
  to?: string;
  statuses?: readonly DealerSaleStatus[];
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

/** One `/transactions` request: the backend binds a single `type`. */
export interface TransactionListParams {
  from?: string;
  to?: string;
  /** Sent as repeated `Types` keys; empty or missing = every type. */
  types?: readonly AccountTransactionType[];
  pageNumber: number;
  pageSize: number;
}

/** `/transactions` as the UI asks for it: any of several types (empty = all). */
export interface TransactionFilters {
  from?: string;
  to?: string;
  types?: readonly AccountTransactionType[];
}

export interface FileDownload {
  blob: Blob;
  fileName: string | null;
}

// ── Admin Suppliers (/api/suppliers) ─────────────────────────────────────────
// A supplier is a Dealer account seen from accounting: what Miqwad owes it,
// what was paid, and how old the unpaid amounts are. All-time figures.
// Since 2026-12-15 the list rows carry no balance/aging; only details do.

export interface SupplierAging {
  unpaid0To30Days: number;
  unpaid31To60Days: number;
  unpaid61To90Days: number;
  unpaidOver90Days: number;
}

export interface SupplierListItem {
  /** The dealer's user id (same id as `/financial-accounts/{id}`). */
  id: number;
  /** Company name, or the full name when there is none. */
  name: string | null;
  phoneNumber: string | null;
  email: string | null;
  isActive: boolean;
  totalPurchases: number;
  totalPaid: number;
  currency: string;
  /**
   * The ACTIVE Miqwad percentage (12.5 = 12.5%). `null` = no active rate
   * (never set, deactivated or deleted) → 0% at checkout. `undefined` = the
   * server did not send the field (older backend build).
   */
  commercialRate: number | null | undefined;
}

export interface SupplierDetails extends SupplierListItem, SupplierAging {
  /** What Miqwad owes now. Negative = the dealer owes Miqwad (after a reversal). */
  outstandingBalance: number;
  fullName: string | null;
  companyName: string | null;
  vatNumber: string | null;
  commercialRegister: string | null;
  address: string | null;
  city: string | null;
  /** Earnings on paid orders not yet received: not payable yet. */
  pendingDelivery: number;
  /** UTC ISO; null when everything is settled. */
  oldestUnpaidSince: string | null;
  /**
   * The dealer's products from `GET /suppliers/{id}`. Shown in the drawer while
   * the dealer has no Miqwad rate (they are not in the Inventory page then).
   * `null` = the server did not send the field (older backend build).
   */
  providerServices: ProviderService[] | null;
}

export interface SuppliersSummary {
  totalOutstandingPayables: number;
  purchasesThisMonth: number;
  paymentsThisMonth: number;
  /** A count of received sale lines not fully paid out (not money). */
  unpaidSales: number;
  /** UTC month start (inclusive). */
  monthStart: string;
  /** UTC month end (exclusive). */
  monthEnd: string;
  currency: string;
  /** Dealers (incl. inactive accounts) with no active Miqwad rate; `null` if not sent. */
  suppliersWithoutCommercialRate: number | null;
}

export type SupplierStatusFilter = "active" | "inactive";
export type SupplierBalanceFilter = "due" | "settled";
/** `hasCommercialRate=true|false` on the wire. */
export type SupplierRateFilter = "set" | "notset";

/** Filters + paging as kept in the URL (`?q=&status=&balance=&rate=&page=&size=`). */
export interface SuppliersListState {
  search: string;
  status: SupplierStatusFilter | null;
  balance: SupplierBalanceFilter | null;
  rate: SupplierRateFilter | null;
  page: number;
  pageSize: number;
}

/** Wire query for `GET /api/suppliers`; omitted keys mean "all". */
export interface SuppliersQueryParams {
  search?: string;
  isActive?: boolean;
  hasOutstandingBalance?: boolean;
  hasCommercialRate?: boolean;
  pageNumber: number;
  pageSize: number;
}

// ── Commercial rates (Miqwad commission) — `/api/CommercialRates` ───────────

/**
 * A dealer's Miqwad commission record. `rate` is a percentage (12.5 = 12.5%),
 * 0..100 with at most 2 decimals; 0 is a real, configured rate. While
 * `isActive` is false, checkout applies 0%. Changes apply to new orders only.
 */
export interface CommercialRate {
  id: number;
  dealerId: number;
  dealerName: string | null;
  rate: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string | null;
}

export interface UpsertCommercialRateInput {
  dealerId: number;
  rate: number;
  isActive: boolean;
}

export interface UpsertCommercialRateResult {
  rate: CommercialRate;
  /** Backend `message`, already localised via Accept-Language. */
  message: string | null;
}
