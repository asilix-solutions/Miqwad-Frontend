/**
 * Transport + adapter for `GET /api/Incomes` (Admin). Responses are validated
 * here so components only see `../types` shapes.
 *
 * TODO(backend): confirm the names behind `IncomeCategory` (1..4). Swagger has
 * the numbers only, so the `categories` filter is not exposed yet.
 */
import { z } from "zod";
import { apiClient } from "@shared/lib/axios";
import { parse } from "@modules/dealer-finance/api/dealerFinanceApi";
import type { IncomesParams, IncomesResult } from "../types";

const money = z.number().finite();
const count = z.number().int().nonnegative();
const optionalDate = z
  .string()
  .nullable()
  .optional()
  .transform((value) => value || null);

const rowSchema = z.object({
  id: z.number().int(),
  note: z
    .string()
    .nullable()
    .optional()
    .transform((value) => (value?.trim() ? value.trim() : null)),
  amount: money,
  discount: money,
  netProfit: money,
});

const incomesSchema = z
  .object({
    from: optionalDate,
    to: optionalDate,
    items: z.object({
      items: z
        .array(rowSchema)
        .nullable()
        .transform((items) => items ?? []),
      pageNumber: z.number().int().positive(),
      pageSize: z.number().int().positive(),
      totalCount: count,
      totalPages: count,
    }),
    totalAmount: money,
    totalDiscount: money,
    totalNetProfit: money,
  })
  .transform(({ items, ...rest }): IncomesResult => ({ ...rest, page: items }));

export function incomesQueryParams(params: IncomesParams): Record<string, unknown> {
  const hasPeriod = Boolean(params.fromDate || params.toDate);
  return {
    PageNumber: params.pageNumber,
    PageSize: params.pageSize,
    // Same field name the other list endpoints accept for FromDate / ToDate.
    DateFilterBy: hasPeriod ? "createdAt" : undefined,
    FromDate: params.fromDate,
    ToDate: params.toDate,
  };
}

export const incomesApi = {
  async list(params: IncomesParams, signal?: AbortSignal): Promise<IncomesResult> {
    const { data } = await apiClient.get<unknown>("/Incomes", {
      params: incomesQueryParams(params),
      signal,
    });
    return parse(incomesSchema, data);
  },
};
