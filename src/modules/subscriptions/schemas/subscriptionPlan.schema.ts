/**
 * @file subscriptionPlan.schema.ts
 * @description Zod schema for the admin Subscription Plan create/edit form.
 * Matches the real backend write DTO exactly:
 *   { name (req, 1-150), description? (<=1000, nullable), price (>=0),
 *     durationInDays (req, int >= 1) }
 *
 * Validation messages are i18n keys (resolved bilingually via i18next by the
 * form) — never hardcoded copy.
 */
import { z } from "zod";

export const subscriptionPlanSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "common.requiredField")
    .max(150, "common.maxLengthExceeded"),
  description: z
    .string()
    .trim()
    .max(1000, "common.maxLengthExceeded")
    .nullish(),
  price: z
    .number("common.requiredField")
    .min(0, "common.mustBeZeroOrMore"),
  durationInDays: z
    .number("common.requiredField")
    .int("superAdmin.plans.form.durationInvalid")
    .min(1, "superAdmin.plans.form.durationInvalid")
    .max(2147483647, "superAdmin.plans.form.durationInvalid"),
});

export type SubscriptionPlanFormValues = z.infer<typeof subscriptionPlanSchema>;
