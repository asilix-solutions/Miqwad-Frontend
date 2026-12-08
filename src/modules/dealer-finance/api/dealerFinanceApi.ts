/**
 * Transport + adapter for Dealer Finance (`/dealer-finance`) and Dealer Payouts
 * (`/dealer-payouts`). Every response is validated here so presentation code
 * only ever sees the domain shapes from `../types`.
 *
 * Contract rules enforced in this file (backend integration guide §2):
 * - Dealer scope never sends `dealerId`; Admin scope always does (except `/balances`).
 * - `Accept-Language` and `Authorization` come from the shared axios interceptor.
 * - Financial writes are never replayed automatically (`_retry: true`).
 */
import { z } from "zod";
import type { AxiosRequestConfig } from "axios";
import { apiClient } from "@shared/lib/axios";
import { AppError } from "@shared/types/api";
import {
  DEALER_SALE_STATUS,
  type CreatePayoutInput,
  type DealerBalance,
  type DealerPayout,
  type DealerPayoutDetail,
  type DealerSaleLineDetail,
  type DealerSalesResult,
  type DealerStatement,
  type DealerToPay,
  type DealerTrendGrouping,
  type FinanceFilters,
  type FinancePage,
  type FinanceScope,
  type FinanceSummary,
  type FinanceTopProduct,
  type FinanceTrendPoint,
  type PayoutListParams,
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
  closingBalance: money,
  pendingDeliveryAtMonthEnd: money,
});

const dealerToPaySchema = z.object({
  dealerId: id,
  dealerName: text,
  balanceDue: money,
  pendingDelivery: money,
  unpaid0To30Days: money,
  unpaid31To60Days: money,
  unpaid61To90Days: money,
  unpaidOver90Days: money,
  oldestUnpaidSince: isoDate.nullable(),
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

function parse<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const result = schema.safeParse(unwrap(raw));
  if (!result.success) throw contractError();
  return result.data;
}

/** Admin must always name the dealer; a Dealer must never send one (guide §2.1). */
function scopeParams(scope: FinanceScope): { dealerId?: number } {
  return scope.kind === "admin" ? { dealerId: id.parse(scope.dealerId) } : {};
}

function filterParams(filters: FinanceFilters) {
  return {
    from: filters.from || undefined,
    to: filters.to || undefined,
    status: filters.status,
    providerServiceId: filters.providerServiceId,
  };
}

// Financial writes must never be replayed by the 401 refresh interceptor.
const writeConfig: AxiosRequestConfig & { _retry: boolean } = { _retry: true };

// ── Export (file response, not the JSON envelope) ────────────────────────────

export interface CsvExport {
  blob: Blob;
  fileName: string | null;
}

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

// ── Public API ───────────────────────────────────────────────────────────────

export const dealerFinanceApi = {
  async balance(scope: FinanceScope, signal?: AbortSignal): Promise<DealerBalance> {
    const { data } = await apiClient.get<unknown>("/dealer-finance/balance", {
      params: scopeParams(scope),
      signal,
    });
    const balance = parse(balanceSchema, data);
    // Never show another dealer's money under this dealer's heading.
    if (scope.kind === "admin" && balance.dealerId !== scope.dealerId) throw contractError();
    return balance;
  },

  async summary(
    scope: FinanceScope,
    filters: FinanceFilters,
    signal?: AbortSignal,
  ): Promise<FinanceSummary> {
    const { data } = await apiClient.get<unknown>("/dealer-finance/summary", {
      params: { ...scopeParams(scope), ...filterParams(filters) },
      signal,
    });
    return parse(summarySchema, data);
  },

  async sales(
    scope: FinanceScope,
    filters: FinanceFilters,
    page: { pageNumber: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<DealerSalesResult> {
    const { data } = await apiClient.get<unknown>("/dealer-finance/sales", {
      params: { ...scopeParams(scope), ...filterParams(filters), ...page },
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
      `/dealer-finance/sales/${id.parse(orderItemId)}`,
      { params: scopeParams(scope), signal },
    );
    return parse(saleDetailSchema, data);
  },

  /** CSV with a BOM; must be fetched with the auth header (a plain link would not send it). */
  async exportSales(scope: FinanceScope, filters: FinanceFilters): Promise<CsvExport> {
    const response = await apiClient.get<Blob>("/dealer-finance/sales/export", {
      params: { ...scopeParams(scope), ...filterParams(filters) },
      responseType: "blob",
      headers: { Accept: "text/csv, application/json" },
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
  },

  async trend(
    scope: FinanceScope,
    filters: FinanceFilters,
    groupBy: DealerTrendGrouping,
    signal?: AbortSignal,
  ): Promise<FinanceTrendPoint[]> {
    const { data } = await apiClient.get<unknown>("/dealer-finance/trend", {
      params: { ...scopeParams(scope), ...filterParams(filters), groupBy },
      signal,
    });
    return parse(trendSchema, data);
  },

  async topProducts(
    scope: FinanceScope,
    filters: FinanceFilters,
    take: number,
    signal?: AbortSignal,
  ): Promise<FinanceTopProduct[]> {
    const { data } = await apiClient.get<unknown>("/dealer-finance/top-products", {
      params: { ...scopeParams(scope), ...filterParams(filters), take },
      signal,
    });
    return parse(topProductsSchema, data);
  },

  async statement(
    scope: FinanceScope,
    period: { year: number; month: number },
    signal?: AbortSignal,
  ): Promise<DealerStatement> {
    const { data } = await apiClient.get<unknown>("/dealer-finance/statement", {
      params: { ...scopeParams(scope), year: period.year, month: period.month },
      signal,
    });
    return parse(statementSchema, data);
  },

  /** Admin only — accounts payable, oldest unpaid first. Takes no `dealerId`. */
  async dealersToPay(
    page: { pageNumber: number; pageSize: number },
    signal?: AbortSignal,
  ): Promise<FinancePage<DealerToPay>> {
    const { data } = await apiClient.get<unknown>("/dealer-finance/balances", {
      params: page,
      signal,
    });
    return parse(pageSchema(dealerToPaySchema), data);
  },

  async payouts(
    scope: FinanceScope,
    params: PayoutListParams,
    signal?: AbortSignal,
  ): Promise<FinancePage<DealerPayout>> {
    const { data } = await apiClient.get<unknown>("/dealer-payouts", {
      params: {
        ...scopeParams(scope),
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
    const { data } = await apiClient.get<unknown>(`/dealer-payouts/${id.parse(payoutId)}`, {
      params: scopeParams(scope),
      signal,
    });
    return parse(payoutDetailSchema, data);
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
    const { data } = await apiClient.post<unknown>("/dealer-payouts", form, {
      ...writeConfig,
      // Let the browser set the multipart boundary; the instance default is JSON.
      headers: { "Content-Type": undefined },
    });
    const payout = parse(payoutDetailSchema, data);
    if (payout.dealerId !== input.dealerId) throw contractError();
    return payout;
  },

  /** Admin only. The covered sales become unpaid again. */
  async voidPayout(payoutId: number): Promise<void> {
    const { data } = await apiClient.delete<unknown>(
      `/dealer-payouts/${id.parse(payoutId)}`,
      writeConfig,
    );
    unwrap(data);
  },
};
