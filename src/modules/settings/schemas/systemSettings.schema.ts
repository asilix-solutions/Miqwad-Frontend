import { z } from "zod";

const websiteName = z
  .string()
  .trim()
  .min(1, { message: "common.requiredField" })
  .max(150, { message: "superAdmin.settings.nameTooLong" });

/** Platform settings form: names and support email are required, documents are free text. */
export const systemSettingsSchema = z.object({
  websiteNameAr: websiteName,
  websiteNameEn: websiteName,
  supportEmail: z
    .string()
    .trim()
    .min(1, { message: "common.requiredField" })
    .max(150, { message: "superAdmin.settings.nameTooLong" })
    .email({ message: "common.invalidEmail" }),
  privacyPolicyAr: z.string(),
  privacyPolicyEn: z.string(),
  termsAndConditionsAr: z.string(),
  termsAndConditionsEn: z.string(),
  websiteConditionsAr: z.string(),
  websiteConditionsEn: z.string(),
});
