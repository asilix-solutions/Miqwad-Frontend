/**
 * @file businessProfileEdit.ts
 * @description Rules for editing the dealer's business record, free of React.
 *
 * `PUT /api/profile/dealer` replaces the whole record and requires every
 * business, address and bank field, while the page edits one section at a
 * time. So a save:
 *  - sends the latest stored record with only the dealer's own changes on top
 *    (`applyBusinessChanges`), never stale copies of the other sections;
 *  - needs every section valid. Stored values the backend would now refuse
 *    (older accounts) are found by `invalidBusinessFields`, so the form can
 *    ask for them wherever the dealer started editing.
 *
 * Field rules are the registration ones (`DEALER_STEP_SCHEMAS`).
 */

import { AppError } from "@shared/types/api";
import {
  resolveProviderServiceSaveError,
  type ProviderServiceSaveError,
} from "@shared/provider-services/lib/saveError";
import {
  DEALER_REGISTER_DEFAULTS,
  DEALER_STEPS,
  DEALER_STEP_SCHEMAS,
  type DealerFieldName,
  type DealerRegisterFormValues,
} from "@modules/auth/register/dealer/dealerRegisterSchema";
import {
  toDealerDetailsBody,
  type DealerDetailsBody,
} from "@modules/auth/register/dealer/dealerPayload";
import { matchDealerFieldFromMessage } from "@modules/auth/register/dealer/dealerServerErrors";
import { normalizeIban } from "@modules/auth/register/dealer/dealerRegisterFormat";
import type { DealerBusinessProfile } from "../types";

export type BusinessSectionKey = "business" | "address" | "bank";

export const BUSINESS_SECTIONS: readonly BusinessSectionKey[] = ["business", "address", "bank"];

/** `UpdateDealerProfileRequestDto.shortNumber` max length. */
export const SHORT_NUMBER_MAX = 50;

/**
 * The registration form shape (so its inputs can be reused as they are) plus
 * the fields that exist only on `/api/profile/dealer`. Account fields stay at
 * their defaults and are never read.
 */
export interface BusinessEditValues extends DealerRegisterFormValues {
  shortNumber: string;
  latitude: number | null;
  longitude: number | null;
}

export type BusinessFieldName = Extract<
  DealerFieldName,
  | "companyName"
  | "commercialRegister"
  | "taxRegistrationStatus"
  | "vatNumber"
  | "city"
  | "district"
  | "street"
  | "buildingNumber"
  | "postalCode"
  | "additionalNumber"
  | "bankName"
  | "bankAccountHolderName"
  | "iban"
>;

export interface BusinessProfileBody extends DealerDetailsBody {
  shortNumber: string | null;
  latitude: number | null;
  longitude: number | null;
}

export type BusinessChanges = Partial<BusinessEditValues>;

const stepIndex = (section: BusinessSectionKey) =>
  DEALER_STEPS.findIndex((step) => step.key === section);

export const sectionFields = (section: BusinessSectionKey) =>
  DEALER_STEPS[stepIndex(section)].fields as readonly BusinessFieldName[];

const ALL_FIELDS: readonly BusinessFieldName[] = BUSINESS_SECTIONS.flatMap(sectionFields);

const COMPARED_FIELDS = [...ALL_FIELDS, "shortNumber", "latitude", "longitude"] as const;

export function toBusinessEditValues(record: DealerBusinessProfile | null): BusinessEditValues {
  return {
    ...DEALER_REGISTER_DEFAULTS,
    companyName: record?.companyName ?? "",
    commercialRegister: record?.commercialRegister ?? "",
    taxRegistrationStatus: record?.taxRegistrationStatus ?? null,
    vatNumber: record?.vatNumber ?? "",
    city: record?.city ?? "",
    district: record?.district ?? "",
    street: record?.street ?? "",
    buildingNumber: record?.buildingNumber ?? "",
    postalCode: record?.postalCode ?? "",
    additionalNumber: record?.additionalNumber ?? "",
    bankName: record?.bankName ?? "",
    bankAccountHolderName: record?.bankAccountHolderName ?? "",
    iban: record?.iban ? normalizeIban(record.iban) : DEALER_REGISTER_DEFAULTS.iban,
    shortNumber: record?.shortNumber ?? "",
    latitude: record?.latitude ?? null,
    longitude: record?.longitude ?? null,
  };
}

/** First error per field over the three sections; the message is an i18n key. */
export function businessFieldErrors(
  values: BusinessEditValues,
): Partial<Record<BusinessFieldName, string>> {
  const errors: Partial<Record<BusinessFieldName, string>> = {};
  for (const section of BUSINESS_SECTIONS) {
    const result = DEALER_STEP_SCHEMAS[stepIndex(section)].safeParse(values);
    if (result.success) continue;
    for (const issue of result.error.issues) {
      const field = issue.path[0] as BusinessFieldName;
      errors[field] ??= issue.message;
    }
  }
  return errors;
}

export function invalidBusinessFields(values: BusinessEditValues): BusinessFieldName[] {
  const errors = businessFieldErrors(values);
  return ALL_FIELDS.filter((field) => errors[field]);
}

const comparable = (value: unknown) => (typeof value === "string" ? value.trim() : value);

/** Only what the dealer changed, compared with what the form opened with. */
export function businessChanges(
  initial: BusinessEditValues,
  current: BusinessEditValues,
): BusinessChanges {
  return Object.fromEntries(
    COMPARED_FIELDS.filter(
      (field) => comparable(initial[field]) !== comparable(current[field]),
    ).map((field) => [field, current[field]]),
  );
}

/** Full request body: the latest stored record with the dealer's changes on top. */
export function applyBusinessChanges(
  latest: DealerBusinessProfile | null,
  changes: BusinessChanges,
): BusinessProfileBody {
  const values: BusinessEditValues = { ...toBusinessEditValues(latest), ...changes };
  if (values.taxRegistrationStatus === null) {
    // Unreachable through the form, which requires a tax status.
    throw new Error("Dealer tax registration status is missing");
  }
  return {
    ...toDealerDetailsBody({ ...values, taxRegistrationStatus: values.taxRegistrationStatus }),
    // Always explicit: what the backend does with an omitted value is undocumented.
    shortNumber: values.shortNumber.trim() || null,
    latitude: values.latitude,
    longitude: values.longitude,
  };
}

/** Payouts go to this account, so a change to it is confirmed before saving. */
export function changesPayoutAccount(changes: BusinessChanges): boolean {
  return sectionFields("bank").some((field) => field in changes);
}

/** `code` when the record could not be re-read, so no save was attempted. */
export const BUSINESS_PROFILE_NOT_SENT = "BUSINESS_PROFILE_NOT_SENT";

export interface BusinessSaveFailure {
  banner: ProviderServiceSaveError;
  /** Backend reasons tied to a form field (first per field). */
  fieldErrors: Array<{ field: BusinessFieldName; message: string }>;
}

const isBusinessField = (field: DealerFieldName | null): field is BusinessFieldName =>
  field !== null && (ALL_FIELDS as readonly DealerFieldName[]).includes(field);

export function resolveBusinessSaveError(error: unknown): BusinessSaveFailure {
  const resolved = resolveProviderServiceSaveError(error);
  if (error instanceof AppError && error.code === BUSINESS_PROFILE_NOT_SENT) {
    return {
      banner: {
        titleKey: "providerService.saveError.title",
        messages: [],
        fallbackKey: "dealer.profile.saveNotSent",
      },
      fieldErrors: [],
    };
  }
  const unconfirmed = resolved.titleKey === "providerService.saveError.unconfirmedTitle";
  const fieldErrors: BusinessSaveFailure["fieldErrors"] = [];
  for (const message of resolved.messages) {
    const field = matchDealerFieldFromMessage(message);
    if (isBusinessField(field) && !fieldErrors.some((e) => e.field === field)) {
      fieldErrors.push({ field, message });
    }
  }
  return {
    // The shared fallbacks talk about catalog items; the backend's own text wins anyway.
    banner: {
      ...resolved,
      fallbackKey: unconfirmed
        ? "dealer.profile.saveUnconfirmed"
        : "providerService.saveError.invalid",
    },
    fieldErrors,
  };
}
