/**
 * @file accountProfile.schemas.ts
 * @description Zod schemas for the signed-in user's own profile: edit form,
 * password reset, and the two-step phone-change flow. Role-neutral — reused
 * by admin, dealer, workshop, and scrap account pages. Error messages are
 * i18n keys, resolved at render time.
 */

import { z } from "zod";
import { SAUDI_LOCAL_MOBILE, toDigitsOnly, toLocalSaudiMobile } from "../lib/saudiPhone";

// Mirrors RegisterRequestDto's backend rule: min 8, lower + upper + digit + special.
const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

// Saudi national ID (starts with 1) or Iqama (starts with 2): 10 digits.
const saudiIdentity = /^[12]\d{9}$/;

/** Form values of the account edit dialog (PUT /api/profile). */
export interface AccountProfileEditFormValues {
  fullName: string;
  identityNumber: string;
  city: string;
  address: string;
}

/**
 * Edit schema for PUT /api/profile (`UpdateProfileRequestDto`, swagger
 * 2026-12-17): only `fullName` is required (1..100); `identityNumber`,
 * `city` and `address` (≤250) are optional. The phone is NOT part of this
 * DTO — it changes through the OTP flow — so it is not validated here.
 *
 * Built from the values the backend already holds: a field the user did not
 * touch is never rejected for its format (it was accepted before), only new
 * input is checked.
 */
export function createAccountProfileEditSchema(initial: AccountProfileEditFormValues) {
  const unchanged = (field: keyof AccountProfileEditFormValues, value: string) =>
    value === initial[field].trim();

  return z.object({
    fullName: z
      .string()
      .trim()
      .min(1, { message: "accountProfile.errors.required" })
      .min(2, { message: "accountProfile.errors.nameTooShort" })
      .max(100, { message: "accountProfile.errors.tooLong" }),
    identityNumber: z
      .string()
      .trim()
      .max(20, { message: "accountProfile.errors.tooLong" })
      .refine((v) => v === "" || unchanged("identityNumber", v) || saudiIdentity.test(v), {
        message: "accountProfile.errors.invalidIdentity",
      }),
    city: z.string().trim().max(100, { message: "accountProfile.errors.tooLong" }),
    address: z.string().trim().max(250, { message: "accountProfile.errors.tooLong" }),
  });
}

/** Identity input keeps Western digits only (Arabic-Indic digits are converted). */
export const sanitizeIdentityInput = (value: string) => toDigitsOnly(value).slice(0, 10);

export const accountResetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .regex(strongPassword, { message: "accountProfile.password.errors.weak" }),
    confirmPassword: z
      .string()
      .min(1, { message: "accountProfile.password.errors.confirmRequired" }),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "accountProfile.password.errors.mismatch",
    path: ["confirmPassword"],
  });

export type AccountResetPasswordFormValues = z.infer<typeof accountResetPasswordSchema>;

export const accountChangePhoneRequestSchema = z.object({
  // Accepts 5XXXXXXXX, 05XXXXXXXX, +966 / 00966 / 966 prefixes and Arabic digits;
  // the parsed value is always the local 9-digit number.
  newPhoneNumber: z
    .string()
    .trim()
    .min(1, { message: "accountProfile.phone.errors.required" })
    .transform(toLocalSaudiMobile)
    .pipe(
      z.string().regex(SAUDI_LOCAL_MOBILE, { message: "accountProfile.phone.errors.invalidPhone" }),
    ),
});

export type AccountChangePhoneRequestFormInput = z.input<typeof accountChangePhoneRequestSchema>;
export type AccountChangePhoneRequestFormValues = z.output<typeof accountChangePhoneRequestSchema>;

export const accountChangePhoneVerifySchema = z.object({
  // VerifyChangePhoneNumberRequestDto: code is exactly 6 characters.
  code: z
    .string()
    .trim()
    .min(1, { message: "accountProfile.phone.errors.codeRequired" })
    .transform(toDigitsOnly)
    .pipe(z.string().regex(/^\d{6}$/, { message: "accountProfile.phone.errors.codeLength" })),
});

export type AccountChangePhoneVerifyFormInput = z.input<typeof accountChangePhoneVerifySchema>;
export type AccountChangePhoneVerifyFormValues = z.output<typeof accountChangePhoneVerifySchema>;
