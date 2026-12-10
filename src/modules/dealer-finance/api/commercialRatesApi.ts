/**
 * Transport + adapter for a dealer's Miqwad commission
 * (`/api/CommercialRates/dealer/{dealerId}`). Admin only; the shared axios
 * interceptor adds `Authorization` and `Accept-Language`.
 *
 * - GET 404 (with a backend envelope) = the dealer has no commission record
 *   yet: an expected business state, returned as `null`, not an error.
 *   A bare 404 (no message) means the route is missing on that server and
 *   stays an error.
 * - PUT creates or updates; its 404 means the dealer does not exist and is
 *   surfaced as an error (never confused with the GET 404).
 */
import { z } from "zod";
import { apiClient } from "@shared/lib/axios";
import { noMutationReplay } from "@shared/lib/confirmedMutation";
import { AppError } from "@shared/types/api";
import { isRecordNotFound } from "../lib/financeErrors";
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
  /** `null` when the dealer has no commission record (GET 404). */
  async getForDealer(dealerId: number, signal?: AbortSignal): Promise<CommercialRate | null> {
    try {
      const { data } = await apiClient.get<unknown>(dealerPath(dealerId), { signal });
      const rate = parse(rateSchema, data);
      if (rate.dealerId !== dealerId) throw contractError();
      return rate;
    } catch (error) {
      if (isRecordNotFound(error)) return null;
      throw error;
    }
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
