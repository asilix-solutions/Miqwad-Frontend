/**
 * @file Wire body for a dealer's business, ZATCA tax, national address and
 * payout bank fields. Shared by POST /api/auth/register/dealer (flat in the
 * body) and admin POST /api/Users (nested under `dealer`), so both send
 * exactly the same normalized values.
 *
 * `vatNumber` is sent only when Registered (1); the IBAN is sent without
 * spaces, uppercase.
 */

import type { TaxRegistrationStatus } from "../../types";
import { normalizeIban } from "./dealerRegisterFormat";

export interface DealerDetailsInput {
  companyName: string;
  commercialRegister: string;
  taxRegistrationStatus: TaxRegistrationStatus;
  vatNumber: string;
  city: string;
  district: string;
  street: string;
  buildingNumber: string;
  postalCode: string;
  additionalNumber: string;
  bankName: string;
  bankAccountHolderName: string;
  iban: string;
}

export interface DealerDetailsBody {
  companyName: string;
  commercialRegister: string;
  taxRegistrationStatus: TaxRegistrationStatus;
  vatNumber?: string;
  city: string;
  district: string;
  street: string;
  buildingNumber: string;
  postalCode: string;
  additionalNumber: string;
  bankName: string;
  bankAccountHolderName: string;
  iban: string;
}

export function toDealerDetailsBody(input: DealerDetailsInput): DealerDetailsBody {
  return {
    companyName: input.companyName.trim(),
    commercialRegister: input.commercialRegister.trim(),
    taxRegistrationStatus: input.taxRegistrationStatus,
    ...(input.taxRegistrationStatus === 1 ? { vatNumber: input.vatNumber.trim() } : {}),
    city: input.city.trim(),
    district: input.district.trim(),
    street: input.street.trim(),
    buildingNumber: input.buildingNumber.trim(),
    postalCode: input.postalCode.trim(),
    additionalNumber: input.additionalNumber.trim(),
    bankName: input.bankName.trim(),
    bankAccountHolderName: input.bankAccountHolderName.trim(),
    iban: normalizeIban(input.iban),
  };
}
