/**
 * Transport + adapter for Financial Accounts (`/financial-accounts`) and Payouts
 * (`/payouts`). Every response is validated here so presentation code only ever
 * sees the domain shapes from `../types`.
 *
 * Contract rules enforced in this file (backend integration guide §2):
 * - The account segment is `me` for a Dealer and the dealer's user id for an
 *   Admin (`accountPath`). Financial-account routes never take `dealerId`.
 * - Payouts: a Dealer never sends `dealerId`; an Admin always does on the list
 *   (query) and on create (form field).
 * - `Accept-Language` and `Authorization` come from the shared axios interceptor.
 * - Financial writes are never replayed automatically (`_retry: true`).
 */
import { z } from "zod";
import type { AxiosRequestConfig } from "axios";
import { apiClient } from "@shared/lib/axios";
import { AppError } from "@shared/types/api";
import {
  ACCOUNT_TRANSACTION_TYPE,
  DEALER_SALE_STATUS,
  PAYOUT_STATUS,
  TOP_PRODUCT_SORT,
  type AccountTransaction,
  type CreatePayoutInput,
  type DealerBalance,
  type DealerPayout,
  type DealerPayoutDetail,
  type DealerSaleLineDetail,
  type DealerSalesResult,
  type DealerStatement,
  type DealerTrendGrouping,
  type FinanceWireFilters,
  type FinancePage,
  type FinanceScope,
  type FinanceSummary,
  type FinanceTopProduct,
  type FileDownload,
  type FinanceTrendPoint,
  type PayoutListParams,
  type TopProductSort,
  type TransactionListParams,
} from "../types";

// ── Schemas ──────────────────────────────────────────────────────────────────

const id = z.number().int().positive();
const money = z.number().finite();
const count = z.number().int().nonnegative();
const isoDate = z.string().min(1);
const text = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value ?? null);
const saleStatus = z.union([
  z.literal(DEALER_SALE_STATUS.PendingDelivery),
  z.literal(DEALER_SALE_STATUS.Earned),
  z.literal(DEALER_SALE_STATUS.PaidOut),
]);

const envelopeSchema = z.object({
  success: z.boolean(),
  message: z.string().nullable().optional(),
  data: z.unknown(),
  errors: z.array(z.string()).nullable().optional(),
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

const balanceSchema = z.object({
  dealerId: id,
  totalEarned: money,
  totalPaidOut: money,
  balanceDue: money,
  pendingDelivery: money,
  oldestUnpaidSince: isoDate.nullable(),
  lastPayoutAt: isoDate.nullable(),
  lastPayoutAmount: money.nullable(),
});

const totalsSchema = z.object({
  sales: money,
  miqwadFee: money,
  yourEarnings: money,
  pendingDelivery: money,
  earned: money,
  paidOut: money,
  balanceDue: money,
  orders: count,
  completedOrders: count
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  units: count,
});

const summarySchema = z.object({
  dealerId: id,
  currentCommercialRate: money
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  totals: totalsSchema,
});

const saleLineSchema = z.object({
  orderItemId: id,
  orderId: id,
  orderNumber: text,
  saleDate: isoDate,
  providerServiceId: id
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  productName: text,
  quantity: count,
  saleAmount: money,
  miqwadFee: money,
  yourEarning: money,
  paidOutAmount: money,
  status: saleStatus,
});

const salesSchema = z.object({ sales: pageSchema(saleLineSchema), totals: totalsSchema });

const saleDetailSchema = saleLineSchema.extend({
  yourUnitPrice: money,
  yourPriceTotal: money,
  commercialRate: money,
  markedUpUnitPrice: money,
  markupAmount: money,
  discountName: text,
  yourDiscount: money,
  couponDiscount: money,
});

const trendSchema = z.array(
  z.object({
    periodStart: isoDate,
    sales: money,
    earned: money,
    pendingDelivery: money,
    units: count,
  }),
);

const topProductsSchema = z.array(
  z.object({
    providerServiceId: id,
    productName: text,
    units: count,
    sales: money,
    yourEarnings: money,
  }),
);

const statementSchema = z.object({
  dealerId: id,
  periodStart: isoDate,
  periodEnd: isoDate,
  openingBalance: money,
  earnings: z.array(
    z.object({
      orderItemId: id,
      orderNumber: text,
      productName: text,
      quantity: count,
      receivedAt: isoDate,
      saleAmount: money,
      miqwadFee: money,
      yourEarning: money,
    }),
  ),
  totalEarnings: money,
  payouts: z.array(z.object({ payoutId: id, paidAt: isoDate, reference: text, amount: money })),
  totalPayouts: money,
  // Older deployments omit these sections; treat a missing list as empty.
  reversals: z
    .array(
      z.object({
        orderItemId: id,
        orderNumber: text,
        productName: text,
        reversedAt: isoDate,
        amount: money,
        reason: text,
      }),
    )
    .nullable()
    .optional()
    .transform((value) => value ?? []),
  totalReversals: money
    .nullable()
    .optional()
    .transform((value) => value ?? 0),
  voidedPayouts: z
    .array(
      z.object({
        payoutId: id,
        reference: text,
        paidAt: isoDate,
        voidedAt: isoDate,
        amount: money,
        reason: text,
      }),
    )
    .nullable()
    .optional()
    .transform((value) => value ?? []),
  totalVoidedPayouts: money
    .nullable()
    .optional()
    .transform((value) => value ?? 0),
  closingBalance: money,
  pendingDeliveryAtMonthEnd: money,
});

/**
 * Receipt links are opened in a new tab: resolve relative paths against the
 * API origin (not the dashboard origin) and accept only http(s) URLs.
 */
export function resolveReceiptUrl(
  value: string | null,
  apiBaseUrl: string | undefined,
): string | null {
  if (!value) return null;
  try {
    const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin;
    const base = new URL(apiBaseUrl ?? "/api", origin);
    const url = new URL(value, base.origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

const payoutSchema = z.object({
  id,
  dealerId: id,
  amount: money,
  paidAt: isoDate,
  reference: text,
  notes: text,
  settledLines: count,
  receiptUrl: text.transform((value) => resolveReceiptUrl(value, apiClient.defaults?.baseURL)),
  createdAt: isoDate,
  status: z.union([z.literal(PAYOUT_STATUS.Paid), z.literal(PAYOUT_STATUS.Voided)]),
  voidedAt: isoDate
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  voidReason: text,
});

const payoutDetailSchema = payoutSchema.extend({
  allocations: z.array(
    z.object({
      orderItemId: id,
      orderId: id,
      orderNumber: text,
      productName: text,
      receivedAt: isoDate,
      lineEarning: money,
      amount: money,
    }),
  ),
});

const optionalId = id
  .nullable()
  .optional()
  .transform((value) => value ?? null);

const transactionSchema = z.object({
  id,
  type: z.union([
    z.literal(ACCOUNT_TRANSACTION_TYPE.Earning),
    z.literal(ACCOUNT_TRANSACTION_TYPE.EarningReversed),
    z.literal(ACCOUNT_TRANSACTION_TYPE.Payout),
    z.literal(ACCOUNT_TRANSACTION_TYPE.PayoutVoided),
  ]),
  amount: money,
  balanceAfter: money,
  effectiveAt: isoDate,
  orderItemId: optionalId,
  orderNumber: text,
  productName: text,
  payoutId: optionalId,
  payoutReference: text,
  reversesEntryId: optionalId,
  reason: text,
});

// ── Envelope helpers ─────────────────────────────────────────────────────────

export const FINANCE_CONTRACT_ERROR = "DEALER_FINANCE_CONTRACT";
export const FINANCE_REJECTED_ERROR = "DEALER_FINANCE_REJECTED";

function contractError(): AppError {
  return new AppError("Invalid dealer finance response", FINANCE_CONTRACT_ERROR);
}

function unwrap(raw: unknown): unknown {
  const envelope = envelopeSchema.safeParse(raw);
  if (!envelope.success) throw contractError();
  if (!envelope.data.success) {
    throw new AppError(
      envelope.data.message ?? "",
      FINANCE_REJECTED_ERROR,
      undefined,
      undefined,
      envelope.data.errors ?? undefined,
    );
  }
  return envelope.data.data;
}

/** Unwraps the `{ success, message, data, errors }` envelope and validates `data`. */
export function parse<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const result = schema.safeParse(unwrap(raw));
  if (!result.success) throw contractError();
  return result.data;
}

/** `/financial-accounts/me` for a Dealer, `/financial-accounts/{userId}` for an Admin (§2.1). */
export function accountPath(scope: FinanceScope, suffix = ""): string {
  const account = scope.kind === "admin" ? String(id.parse(scope.dealerId)) : "me";
  return `/financial-accounts/${account}${suffix}`;
}

/** Payouts: an Admin must always name the dealer; a Dealer must never send one (§2.1). */
function payoutScopeParams(scope: FinanceScope): { dealerId?: number } {
  return scope.kind === "admin" ? { dealerId: id.parse(scope.dealerId) } : {};
}

/**
 * Arrays go out as repeated keys (`Statuses=1&Statuses=3`), never `Statuses[]=1`
 * or comma-joined: the backend list-filter update (2026-12-14) binds them that way.
 */
const REPEATED_KEYS = { indexes: null } as const;

/** `undefined` for an empty list so no filter key is sent at all. */
function listParam<T>(values: readonly T[] | undefined): T[] | undefined {
  return values && values.length > 0 ? [...values] : undefined;
}

/**
 * The old singular `status` / `type` keys are silently ignored by the backend
 * (unfiltered results), so only the plural names are sent.
 */
function filterParams(filters: FinanceWireFilters) {
  return {
    from: filters.from || undefined,
    to: filters.to || undefined,
    Statuses: listParam(filters.statuses),
    providerServiceId: filters.providerServiceId,
  };
}

// Financial writes must never be replayed by the 401 refresh interceptor.
const writeConfig: AxiosRequestConfig & { _retry: boolean } = { _retry: true };

// ── Files (CSV / PDF responses, not the JSON envelope) ───────────────────────

/** Reads `filename*=UTF-8''…` first, then `filename="…"`. */
export function parseContentDispositionFileName(header: unknown): string | null {
  if (typeof header !== "string") return null;
  const encoded = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // Fall through to the plain filename parameter.
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/.exec(header);
  return plain ? plain[1].trim() : null;
}

async function readBlobError(blob: unknown, status: number): Promise<AppError> {
  if (blob instanceof Blob) {
    try {
      const envelope = envelopeSchema.safeParse(JSON.parse(await blob.text()));
      if (envelope.success) {
        return new AppError(
          envelope.data.message ?? "",
          FINANCE_REJECTED_ERROR,
          status,
          undefined,
          envelope.data.errors ?? undefined,
        );
      }
    } catch {
      // Not a JSON envelope — fall back to a generic, status-classified error.
    }
  }
  return new AppError("", FINANCE_REJECTED_ERROR, status);
}

/**
 * Downloads a file with the auth + language headers (a plain link would send
 * neither). Errors come back as the JSON envelope inside a blob.
 */
async function getFile(
  url: string,
  params: Record<string, unknown>,
  accept: string,
): Promise<FileDownload> {
  const response = await apiClient.get<Blob>(url, {
    params,
    paramsSerializer: REPEATED_KEYS,
    responseType: "blob",
    headers: { Accept: `${accept}, application/json` },
    // Keep 401 on the interceptor's session path; read other 4xx bodies here,
    // because a blob response hides the JSON error envelope from it.
    validateStatus: (status) => status < 500 && status !== 401,
  });
  if (response.status < 200 || response.status >= 300) {
    throw await readBlobError(response.data, response.status);
  }
  return {
    blob: response.data,
    fileName: parseContentDispositionFileName(response.headers["content-disposition"]),
  };
}

// ── Public API ───────────────────────────────────────────────────────────────

export const dealerFinanceApi = {
  async balance(scope: FinanceScope, signal?: AbortSignal): Promise<DealerBalance> {
    const { data } = await apiClient.get<unknown>(accountPath(scope), { signal });
    const balance = parse(balanceSchema, data);
    // Never show another dealer's money under this dealer's heading.
    if (scope.kind === "admin" && balance.dealerId !== scope.dealerId) throw contractError();
    return balance;
  },

  async summary(
    scope: FinanceScope,
    filters: FinanceWireFilters,
    signal?: AbortSignal,
  ): Promise<FinanceSummary> {
    const { data } = await apiClient.get<unknown>(accountPath(scope, "/summary"), {
      paramsSerializer: REPEATED_KEYS,
      params: filterParams(filters),
      signal,
    });
    return parse(summarySchema, data);
  },

  async sales(
    scope: FinanceScope,
    filters: FinanceWireFilters,
    page: { pageNumber: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<DealerSalesResult> {
    const { data } = await apiClient.get<unknown>(accountPath(scope, "/sales"), {
      paramsSerializer: REPEATED_KEYS,
      params: { ...filterParams(filters), ...page },
      signal,
    });
    return parse(salesSchema, data);
  },

  async saleDetail(
    scope: FinanceScope,
    orderItemId: number,
    signal?: AbortSignal,
  ): Promise<DealerSaleLineDetail> {
    const { data } = await apiClient.get<unknown>(
      accountPath(scope, `/sales/${id.parse(orderItemId)}`),
      { signal },
    );
    return parse(saleDetailSchema, data);
  },

  /** CSV with a BOM; must be fetched with the auth header (a plain link would not send it). */
  exportSales(scope: FinanceScope, filters: FinanceWireFilters): Promise<FileDownload> {
    return getFile(accountPath(scope, "/sales/export"), filterParams(filters), "text/csv");
  },

  async trend(
    scope: FinanceScope,
    filters: FinanceWireFilters,
    groupBy: DealerTrendGrouping,
    signal?: AbortSignal,
  ): Promise<FinanceTrendPoint[]> {
    const { data } = await apiClient.get<unknown>(accountPath(scope, "/trend"), {
      paramsSerializer: REPEATED_KEYS,
      params: { ...filterParams(filters), groupBy },
      signal,
    });
    return parse(trendSchema, data);
  },

  async topProducts(
    scope: FinanceScope,
    filters: FinanceWireFilters,
    take: number,
    signal?: AbortSignal,
    sortBy: TopProductSort = TOP_PRODUCT_SORT.Earnings,
  ): Promise<FinanceTopProduct[]> {
    const { data } = await apiClient.get<unknown>(accountPath(scope, "/top-products"), {
      paramsSerializer: REPEATED_KEYS,
      params: { ...filterParams(filters), take, sortBy },
      signal,
    });
    return parse(topProductsSchema, data);
  },

  async statement(
    scope: FinanceScope,
    period: { year: number; month: number },
    signal?: AbortSignal,
  ): Promise<DealerStatement> {
    const { data } = await apiClient.get<unknown>(accountPath(scope, "/statement"), {
      params: { year: period.year, month: period.month },
      signal,
    });
    return parse(statementSchema, data);
  },

  /** The same statement as a PDF (Arabic is laid out right to left by the server). */
  statementPdf(
    scope: FinanceScope,
    period: { year: number; month: number },
  ): Promise<FileDownload> {
    return getFile(
      accountPath(scope, "/statement/pdf"),
      { year: period.year, month: period.month },
      "application/pdf",
    );
  },

  /** Account history, newest first; `balanceAfter` counts every row even when filtered. */
  async transactions(
    scope: FinanceScope,
    params: TransactionListParams,
    signal?: AbortSignal,
  ): Promise<FinancePage<AccountTransaction>> {
    const { data } = await apiClient.get<unknown>(accountPath(scope, "/transactions"), {
      paramsSerializer: REPEATED_KEYS,
      params: {
        from: params.from || undefined,
        to: params.to || undefined,
        Types: listParam(params.types),
        pageNumber: params.pageNumber,
        pageSize: params.pageSize,
      },
      signal,
    });
    return parse(pageSchema(transactionSchema), data);
  },

  /**
   * Account balance at the end of a day (or now, without one): `balanceAfter`
   * of the newest transaction on or before it (it counts every transaction,
   * guide §3.10), or 0 when the account has none yet.
   */
  async balanceAsOf(
    scope: FinanceScope,
    day: string | undefined,
    signal?: AbortSignal,
  ): Promise<number> {
    const page = await dealerFinanceApi.transactions(
      scope,
      { to: day, pageNumber: 1, pageSize: 1 },
      signal,
    );
    return page.items[0]?.balanceAfter ?? 0;
  },

  /** Admin only — accounts payable, oldest unpaid first, then highest balance. */
  async payouts(
    scope: FinanceScope,
    params: PayoutListParams,
    signal?: AbortSignal,
  ): Promise<FinancePage<DealerPayout>> {
    const { data } = await apiClient.get<unknown>("/payouts", {
      params: {
        ...payoutScopeParams(scope),
        from: params.from || undefined,
        to: params.to || undefined,
        pageNumber: params.pageNumber,
        pageSize: params.pageSize,
      },
      signal,
    });
    return parse(pageSchema(payoutSchema), data);
  },

  async payoutDetail(
    scope: FinanceScope,
    payoutId: number,
    signal?: AbortSignal,
  ): Promise<DealerPayoutDetail> {
    const { data } = await apiClient.get<unknown>(`/payouts/${id.parse(payoutId)}`, { signal });
    const payout = parse(payoutDetailSchema, data);
    // An Admin opened this from one dealer's page: never show another dealer's payout there.
    if (scope.kind === "admin" && payout.dealerId !== scope.dealerId) throw contractError();
    return payout;
  },

  /** Admin only. multipart/form-data; `.` decimal separator; returns the allocations. */
  async createPayout(input: CreatePayoutInput): Promise<DealerPayoutDetail> {
    const form = new FormData();
    form.append("DealerId", String(id.parse(input.dealerId)));
    form.append("Amount", input.amount.toFixed(2));
    form.append("PaidAt", input.paidAt.toISOString());
    form.append("Reference", input.reference);
    if (input.notes) form.append("Notes", input.notes);
    if (input.receipt) form.append("Receipt", input.receipt);
    const { data } = await apiClient.post<unknown>("/payouts", form, {
      ...writeConfig,
      // Let the browser set the multipart boundary; the instance default is JSON.
      headers: { "Content-Type": undefined },
    });
    const payout = parse(payoutDetailSchema, data);
    if (payout.dealerId !== input.dealerId) throw contractError();
    return payout;
  },

  /**
   * Admin only. The payout stays listed as Voided, the sales it covered become
   * unpaid again and a "Payout voided" transaction returns the amount.
   */
  async voidPayout(input: { payoutId: number; reason: string }): Promise<void> {
    const { data } = await apiClient.post<unknown>(
      `/payouts/${id.parse(input.payoutId)}/void`,
      { reason: input.reason },
      writeConfig,
    );
    unwrap(data);
  },
};
