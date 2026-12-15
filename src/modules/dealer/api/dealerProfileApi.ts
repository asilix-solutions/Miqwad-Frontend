/**
 * @file dealerProfileApi.ts
 *
 * `GET /api/profile/dealer` — the signed-in dealer's business record: the
 * business, ZATCA tax, national address and payout bank data entered in
 * the registration wizard (`/api/auth/register/dealer`).
 *
 * Shape from Swagger (`DealerProfileResponseDto`, re-read 2026-12-15); not
 * yet confirmed by a live authenticated GET, so every field degrades to
 * `null`. A 404 is read as "this account has no dealer record yet" (older
 * dealers created before the wizard) and returns `null`.
 */

import { apiClient } from "@shared/lib/axios";
import { AppError } from "@shared/types/api";
import { unwrapEnvelope } from "@modules/auth/api/auth.adapter";
import type { DealerBusinessProfile } from "../types";

interface RawDealerProfile {
  companyName?: unknown;
  commercialRegister?: unknown;
  taxRegistrationStatus?: unknown;
  vatNumber?: unknown;
  address?: unknown;
  city?: unknown;
  district?: unknown;
  street?: unknown;
  buildingNumber?: unknown;
  postalCode?: unknown;
  additionalNumber?: unknown;
  bankName?: unknown;
  bankAccountHolderName?: unknown;
  iban?: unknown;
  shortNumber?: unknown;
  latitude?: unknown;
  longitude?: unknown;
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

const coordinate = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** 1 Registered, 2 Not registered; anything else is unknown. */
function taxStatus(value: unknown): 1 | 2 | null {
  return value === 1 || value === 2 ? value : null;
}

export function adaptDealerProfile(raw: unknown): DealerBusinessProfile | null {
  const data = unwrapEnvelope<RawDealerProfile | null>(raw);
  if (!data || typeof data !== "object") return null;
  return {
    companyName: text(data.companyName),
    commercialRegister: text(data.commercialRegister),
    taxRegistrationStatus: taxStatus(data.taxRegistrationStatus),
    vatNumber: text(data.vatNumber),
    composedAddress: text(data.address),
    city: text(data.city),
    district: text(data.district),
    street: text(data.street),
    buildingNumber: text(data.buildingNumber),
    postalCode: text(data.postalCode),
    additionalNumber: text(data.additionalNumber),
    shortNumber: text(data.shortNumber),
    latitude: coordinate(data.latitude),
    longitude: coordinate(data.longitude),
    bankName: text(data.bankName),
    bankAccountHolderName: text(data.bankAccountHolderName),
    iban: text(data.iban),
  };
}

export const dealerProfileApi = {
  getBusinessProfile: async (): Promise<DealerBusinessProfile | null> => {
    try {
      const { data } = await apiClient.get("/profile/dealer");
      return adaptDealerProfile(data);
    } catch (err) {
      if (err instanceof AppError && err.status === 404) return null;
      throw err;
    }
  },
};
