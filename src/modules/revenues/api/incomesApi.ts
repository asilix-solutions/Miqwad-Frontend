/**
 * Transport + adapter for `GET /api/Incomes` (Admin). Responses are validated
 * here so components only see `../types` shapes. The rows are one total per
 * category (4 at most), so the paged wrapper around them is dropped.
 */
import { z } from "zod";
import { apiClient } from "@shared/lib/axios";
import { parse } from "@modules/dealer-finance/api/dealerFinanceApi";
import type { IncomesParams, IncomesResult } from "../types";

const money = z.number().finite();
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
    }),
    totalAmount: money,
    totalDiscount: money,
    totalNetProfit: money,
  })
  .transform(({ items, ...rest }): IncomesResult => ({ ...rest, rows: items.items }));

/** Documented filters only: an unknown field is answered with a 400. */
export function incomesQueryParams(params: IncomesParams): Record<string, unknown> {
  return {
    FromDate: params.fromDate,
    ToDate: params.toDate,
    categories: params.categories?.length ? params.categories : undefined,
  };
}

export const incomesApi = {
  async list(params: IncomesParams, signal?: AbortSignal): Promise<IncomesResult> {
    const { data } = await apiClient.get<unknown>("/Incomes", {
      params: incomesQueryParams(params),
      // `categories=1&categories=3`, the way the backend binds lists.
      paramsSerializer: { indexes: null },
      signal,
    });
    return parse(incomesSchema, data);
  },
};
