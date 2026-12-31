/**
 * Transport + adapter for a dealer's Miqwad commission
 * (`/api/CommercialRates/dealer/{dealerId}`). The PUT is admin only; a
 * dealer may GET their own record. The shared axios interceptor adds
 * `Authorization` and `Accept-Language`.
 *
 * - GET 200 with `data: null` = the dealer exists but has no commercial rate
 *   yet (backend change 2026-12-21; it used to be a 404). Returned as `null`.
 * - GET/PUT 404 = the user does not exist or is not a dealer: always an error.
 * - PUT creates the rate when there is none and updates it otherwise.
 */
import { z } from "zod";
import { apiClient } from "@shared/lib/axios";
import { noMutationReplay } from "@shared/lib/confirmedMutation";
import { AppError } from "@shared/types/api";
import { FINANCE_CONTRACT_ERROR, parse } from "./dealerFinanceApi";
import type {
  CommercialRate,
  UpsertCommercialRateInput,
  UpsertCommercialRateResult,
} from "../types";

const id = z.number().int().positive();

/** 0..100, at most 2 decimals (business rule; the server validates too). */
export const COMMERCIAL_RATE_MIN = 0;
export const COMMERCIAL_RATE_MAX = 100;

const rateSchema = z.object({
  id,
  dealerId: id,
  dealerName: z
    .string()
    .nullable()
    .optional()
    .transform((value) => (value?.trim() ? value : null)),
  rate: z.number().finite().min(COMMERCIAL_RATE_MIN).max(COMMERCIAL_RATE_MAX),
  isActive: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value || null),
});

function contractError(): AppError {
  return new AppError("Invalid commercial rate response", FINANCE_CONTRACT_ERROR);
}

function dealerPath(dealerId: number): string {
  return `/CommercialRates/dealer/${id.parse(dealerId)}`;
}

function envelopeMessage(raw: unknown): string | null {
  if (raw === null || typeof raw !== "object" || !("message" in raw)) return null;
  const { message } = raw as { message: unknown };
  return typeof message === "string" && message.trim() ? message : null;
}

export const commercialRatesApi = {
  /** `null` when the dealer has no commercial rate (`200`, `data: null`). */
  async getForDealer(dealerId: number, signal?: AbortSignal): Promise<CommercialRate | null> {
    const { data } = await apiClient.get<unknown>(dealerPath(dealerId), { signal });
    const rate = parse(rateSchema.nullable(), data);
    if (rate !== null && rate.dealerId !== dealerId) throw contractError();
    return rate;
  },

  async upsertForDealer(input: UpsertCommercialRateInput): Promise<UpsertCommercialRateResult> {
    const { data } = await apiClient.put<unknown>(
      dealerPath(input.dealerId),
      { rate: input.rate, isActive: input.isActive },
      // Never replayed by the 401 refresh interceptor.
      noMutationReplay,
    );
    const rate = parse(rateSchema, data);
    if (rate.dealerId !== input.dealerId) throw contractError();
    return { rate, message: envelopeMessage(data) };
  },
};
