/**
 * @file Dealer form — form shape, step layout and per-step Zod schemas.
 * Shared by the public signup wizard (POST /api/auth/register/dealer) and
 * the admin "Add dealer" page (POST /api/Users with role 2 and a nested
 * `dealer` object) so both forms validate identically.
 *
 * Every pattern and length here mirrors the backend contract (Dec 2026,
 * live on main) so users see errors inline before submitting; the server
 * remains the source of truth and its errors are still surfaced (see
 * `dealerServerErrors.ts`).
 *
 * Validation messages are i18n KEYS resolved with t() at render time.
 */

import { z } from "zod";
import type { TaxRegistrationStatus } from "../../types";

/** Backend patterns, kept verbatim so the client never drifts from the API. */
export const DEALER_PATTERNS = {
  /** Local Saudi mobile (5XXXXXXXX) → sent as 009665XXXXXXXX. */
  localMobile: /^5\d{8}$/,
  password: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9]).{8,}$/,
  commercialRegister: /^\d{10}$/,
  vatNumber: /^3\d{13}3$/,
  buildingNumber: /^\d{4}$/,
  postalCode: /^\d{5}$/,
  additionalNumber: /^\d{4}$/,
  iban: /^SA\d{22}$/,
} as const;

/** Backend max lengths (characters). */
export const DEALER_LIMITS = {
  fullName: 100,
  email: 150,
  identityNumber: 20,
  companyName: 200,
  city: 100,
  district: 100,
  street: 150,
  bankName: 100,
  bankAccountHolderName: 200,
} as const;

export const TAX_STATUS_REGISTERED: TaxRegistrationStatus = 1;
export const TAX_STATUS_NOT_REGISTERED: TaxRegistrationStatus = 2;

export interface DealerRegisterFormValues {
  // Account
  fullName: string;
  email: string;
  /** Local 9-digit mobile; the API layer adds the 00966 prefix. */
  phone: string;
  password: string;
  confirmPassword: string;
  identityNumber: string;
  // Business & tax
  companyName: string;
  commercialRegister: string;
  /** null until the user picks one — tax status is never pre-selected. */
  taxRegistrationStatus: TaxRegistrationStatus | null;
  vatNumber: string;
  // National address
  city: string;
  district: string;
  street: string;
  buildingNumber: string;
  postalCode: string;
  additionalNumber: string;
  // Payout bank account
  bankName: string;
  bankAccountHolderName: string;
  /** Stored normalized (uppercase, no spaces); displayed grouped in 4s. */
  iban: string;
  // Final step
  termsOfServiceAccepted: boolean;
}

export type DealerFieldName = keyof DealerRegisterFormValues;

export const DEALER_REGISTER_DEFAULTS: DealerRegisterFormValues = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  identityNumber: "",
  companyName: "",
  commercialRegister: "",
  taxRegistrationStatus: null,
  vatNumber: "",
  city: "",
  district: "",
  street: "",
  buildingNumber: "",
  postalCode: "",
  additionalNumber: "",
  bankName: "",
  bankAccountHolderName: "",
  iban: "SA",
  termsOfServiceAccepted: false,
};

export type DealerStepKey = "account" | "business" | "address" | "bank" | "review";

export interface DealerStepDefinition {
  key: DealerStepKey;
  fields: readonly DealerFieldName[];
}

/** Public signup steps (with password and terms). */
export const DEALER_STEPS: ReadonlyArray<DealerStepDefinition> = [
  {
    key: "account",
    fields: ["fullName", "email", "phone", "password", "confirmPassword", "identityNumber"],
  },
  {
    key: "business",
    fields: ["companyName", "commercialRegister", "taxRegistrationStatus", "vatNumber"],
  },
  {
    key: "address",
    fields: ["city", "district", "street", "buildingNumber", "postalCode", "additionalNumber"],
  },
  { key: "bank", fields: ["bankName", "bankAccountHolderName", "iban"] },
  { key: "review", fields: ["termsOfServiceAccepted"] },
];

export const DEALER_REVIEW_STEP_INDEX = DEALER_STEPS.length - 1;

/**
 * Admin "Add dealer" steps: no password (the backend emails a set-password
 * link) and no terms. The password/terms values stay at their defaults in
 * the shared form shape and are never sent.
 */
export const ADMIN_DEALER_STEPS: ReadonlyArray<DealerStepDefinition> = [
  { key: "account", fields: ["fullName", "email", "phone", "identityNumber"] },
  DEALER_STEPS[1],
  DEALER_STEPS[2],
  DEALER_STEPS[3],
  { key: "review", fields: [] },
];

/** Index of the step that owns a field, or -1 when the form has no such field. */
export function dealerStepOfField(
  field: DealerFieldName,
  steps: ReadonlyArray<DealerStepDefinition> = DEALER_STEPS,
): number {
  return steps.findIndex((step) => step.fields.includes(field));
}

const MSG = "auth.dealerSignup.errors";

const requiredText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, { message: "common.requiredField" })
    .max(max, { message: `${MSG}.tooLong` });

const exactDigits = (pattern: RegExp, message: string) =>
  z.string().trim().min(1, { message: "common.requiredField" }).regex(pattern, { message });

// Object-level refinements run even when other fields in the step still
// have errors (`when`), so a password mismatch or a missing VAT number is
// reported together with the rest instead of one round later.
const alwaysCheck = () => true;

const accountIdentityFields = {
  fullName: requiredText(DEALER_LIMITS.fullName),
  email: z
    .string()
    .trim()
    .min(1, { message: "common.requiredField" })
    .max(DEALER_LIMITS.email, { message: `${MSG}.tooLong` })
    .email({ message: "common.invalidEmail" }),
  identityNumber: z
    .string()
    .trim()
    .max(DEALER_LIMITS.identityNumber, { message: `${MSG}.tooLong` }),
};

const accountSchema = z
  .object({
    ...accountIdentityFields,
    phone: z.string().trim().regex(DEALER_PATTERNS.localMobile, { message: "auth.invalidPhone" }),
    password: z
      .string()
      .regex(DEALER_PATTERNS.password, { message: "auth.register.errors.passwordWeak" }),
    confirmPassword: z.string().min(1, { message: "auth.register.errors.confirmRequired" }),
  })
  .refine((v) => v.confirmPassword === "" || v.password === v.confirmPassword, {
    message: "auth.register.errors.passwordMismatch",
    path: ["confirmPassword"],
    when: alwaysCheck,
  });

const businessSchema = z
  .object({
    companyName: requiredText(DEALER_LIMITS.companyName),
    commercialRegister: exactDigits(
      DEALER_PATTERNS.commercialRegister,
      `${MSG}.commercialRegister`,
    ),
    taxRegistrationStatus: z
      .union([z.literal(1), z.literal(2), z.null()])
      .refine((v) => v !== null, { message: `${MSG}.taxStatusRequired` }),
    vatNumber: z.string(),
  })
  .refine((v) => v.taxRegistrationStatus !== TAX_STATUS_REGISTERED || v.vatNumber.trim() !== "", {
    message: `${MSG}.vatRequired`,
    path: ["vatNumber"],
    when: alwaysCheck,
  })
  .refine(
    (v) =>
      v.taxRegistrationStatus !== TAX_STATUS_REGISTERED ||
      v.vatNumber.trim() === "" ||
      DEALER_PATTERNS.vatNumber.test(v.vatNumber.trim()),
    { message: `${MSG}.vatNumber`, path: ["vatNumber"], when: alwaysCheck },
  );

const addressSchema = z.object({
  city: requiredText(DEALER_LIMITS.city),
  district: requiredText(DEALER_LIMITS.district),
  street: requiredText(DEALER_LIMITS.street),
  buildingNumber: exactDigits(DEALER_PATTERNS.buildingNumber, `${MSG}.buildingNumber`),
  postalCode: exactDigits(DEALER_PATTERNS.postalCode, `${MSG}.postalCode`),
  additionalNumber: exactDigits(DEALER_PATTERNS.additionalNumber, `${MSG}.additionalNumber`),
});

const bankSchema = z.object({
  bankName: requiredText(DEALER_LIMITS.bankName),
  bankAccountHolderName: requiredText(DEALER_LIMITS.bankAccountHolderName),
  iban: z.string().regex(DEALER_PATTERNS.iban, { message: `${MSG}.iban` }),
});

const reviewSchema = z.object({
  termsOfServiceAccepted: z.boolean().refine((accepted) => accepted === true, {
    message: "auth.register.errors.termsRequired",
  }),
});

/** Admin account step: phone is optional (empty = not sent), no password. */
const adminAccountSchema = z.object({
  ...accountIdentityFields,
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || DEALER_PATTERNS.localMobile.test(v), {
      message: "auth.invalidPhone",
    }),
});

/** Any Zod schema that validates (part of) the dealer form. */
export type DealerStepSchema = z.ZodType<unknown>;

/** One schema per wizard step, in `DEALER_STEPS` order. */
export const DEALER_STEP_SCHEMAS: ReadonlyArray<DealerStepSchema> = [
  accountSchema,
  businessSchema,
  addressSchema,
  bankSchema,
  reviewSchema,
];

/** One schema per admin step, in `ADMIN_DEALER_STEPS` order. */
export const ADMIN_DEALER_STEP_SCHEMAS: ReadonlyArray<DealerStepSchema> = [
  adminAccountSchema,
  businessSchema,
  addressSchema,
  bankSchema,
  z.object({}),
];
