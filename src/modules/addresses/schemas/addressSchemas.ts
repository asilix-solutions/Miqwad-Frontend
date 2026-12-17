/**
 * @file addressSchemas.ts
 * @description Zod validation for the address create/edit form. Error
 * messages are i18n keys (translated at render time via `t()`), not literal
 * strings, so both ar/en are covered from a single schema.
 */
import { z } from "zod";

// Limits mirror Create/UpdateAddressDto (swagger 2026-12-17): title ≤150,
// description ≤500, shortNumber ≤50, all required. Whitespace-only is empty.
export const addressSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "addresses.validation.titleRequired")
    .max(150, "common.maxLengthExceeded"),
  description: z
    .string()
    .trim()
    .min(1, "addresses.validation.descriptionRequired")
    .max(500, "common.maxLengthExceeded"),
  shortNumber: z
    .string()
    .trim()
    .min(1, "addresses.validation.shortNumberRequired")
    .max(50, "common.maxLengthExceeded"),
  longitude: z
    .number()
    .min(-180, "addresses.validation.longitudeRange")
    .max(180, "addresses.validation.longitudeRange"),
  latitude: z
    .number()
    .min(-90, "addresses.validation.latitudeRange")
    .max(90, "addresses.validation.latitudeRange"),
});

export type AddressFormValues = z.infer<typeof addressSchema>;
