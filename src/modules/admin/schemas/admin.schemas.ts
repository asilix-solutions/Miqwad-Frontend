import { z } from "zod";

/** Schema used by the admin reject dialog. */
export const rejectProviderSchema = z.object({
  reason: z
    .string()
    .min(3, { message: "common.requiredField" })
    .max(500),
});

export type RejectProviderFormValues = z.infer<typeof rejectProviderSchema>;

/** Schema used by the admin suspend user dialog. */
export const suspendUserSchema = z.object({
  reason: z
    .string()
    .min(3, { message: "common.requiredField" })
    .max(500),
});

export type SuspendUserFormValues = z.infer<typeof suspendUserSchema>;




/** Schema used by the admin category create/edit dialog. */
export const categorySchema = z.object({
  nameAr: z
    .string()
    .min(2, { message: "common.requiredField" })
    .max(100),
  nameEn: z
    .string()
    .min(2, { message: "common.requiredField" })
    .max(100),
  iconUrl: z.string().url({ message: "common.invalidUrl" }).optional().or(z.literal("")),
  colorHint: z.enum(["blue", "green", "orange", "purple", "red", "navy"]).optional(),

  // Hierarchy fields (Phase 3 form will populate these; optional here so Phase 2 compiles)
  parentId: z.number().nullable().optional(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  providerTypeScope: z.enum(["dealer", "workshop", "scrap"]).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().optional(),
});

export type CategoryFormValues = z.infer<typeof categorySchema>;

/** Schema used by the admin PARENT (level-1) category dialog — real backend, single Arabic name. */
export const parentCategorySchema = z.object({
  name: z
    .string()
    .min(1, { message: "common.requiredField" })
    .max(150),
});

export type ParentCategoryFormValues = z.infer<typeof parentCategorySchema>;

/** Schema used by the admin city create/edit dialog. */
export const citySchema = z.object({
  nameAr: z
    .string()
    .min(2, { message: "common.requiredField" })
    .max(100),
  nameEn: z
    .string()
    .min(2, { message: "common.requiredField" })
    .max(100),
});

export type CityFormValues = z.infer<typeof citySchema>;

export { createCitySchema, type CreateCityFormValues, type CreateCityParsedValues } from "./citySchema";


/** Schema used by the admin brand create/edit dialog — real backend, single name + optional logo file. */
export const brandSchema = z.object({
  name: z
    .string()
    .min(1, { message: "common.requiredField" })
    .max(150),
  image: z
    .file()
    .mime(["image/png", "image/jpeg", "image/webp", "image/gif"], "superAdmin.brands.form.invalidImage")
    .max(5 * 1024 * 1024, "superAdmin.brands.form.tooLarge")
    .optional(),
});

export type BrandFormValues = z.infer<typeof brandSchema>;

/** Schema used by the admin model create/edit dialog — real backend, single name. */
export const modelSchema = z.object({
  name: z
    .string()
    .min(1, { message: "common.requiredField" })
    .max(150),
});

export type ModelFormValues = z.infer<typeof modelSchema>;

/** Schema used by the admin service create/edit dialog. */
export const serviceSchema = z.object({
  nameAr: z
    .string()
    .min(2, { message: "common.requiredField" })
    .max(100),
  nameEn: z
    .string()
    .min(2, { message: "common.requiredField" })
    .max(100),
  categoryId: z.number().positive({ message: "superAdmin.services.errors.pickLeafCategory" }),
  basePrice: z.number().min(0, { message: "common.requiredField" }),
  estimatedDuration: z.number().nullable().optional(),
  descriptionAr: z.string().nullable().optional(),
  descriptionEn: z.string().nullable().optional(),
  isActive: z.boolean(),
  sortOrder: z.number().nullable().optional(),
});

export type ServiceFormValues = z.infer<typeof serviceSchema>;



/**
 * Subscription plan schema moved to its own live module —
 * see src/modules/subscriptions/schemas/subscriptionPlan.schema.ts.
 */

/** Schema used by the admin notification template create/edit dialog. */
export const templateSchema = z.object({
  nameAr: z.string().min(2, { message: "common.requiredField" }).max(100),
  nameEn: z.string().min(2, { message: "common.requiredField" }).max(100),
  titleAr: z.string().min(2, { message: "common.requiredField" }).max(200),
  titleEn: z.string().min(2, { message: "common.requiredField" }).max(200),
  bodyAr: z.string().min(2, { message: "common.requiredField" }),
  bodyEn: z.string().min(2, { message: "common.requiredField" }),
  variables: z.array(z.string()).optional(),
  channel: z.enum(["in_app", "push", "email", "sms"]),
  isActive: z.boolean(),
});

export type TemplateFormValues = z.infer<typeof templateSchema>;

/** Schema used by the admin send notification dialog. */
export const sendNotificationSchema = z.object({
  templateId: z.string().optional().nullable(),
  titleAr: z.string().min(2, { message: "common.requiredField" }).max(200),
  titleEn: z.string().min(2, { message: "common.requiredField" }).max(200),
  bodyAr: z.string().min(2, { message: "common.requiredField" }),
  bodyEn: z.string().min(2, { message: "common.requiredField" }),
  audience: z.enum(["all", "customers", "providers"]),
  channel: z.enum(["in_app", "push", "email", "sms"]),
});

export type SendNotificationFormValues = z.infer<typeof sendNotificationSchema>;

/** Schema used by the admin audit log filter. */
export const auditFilterSchema = z.object({
  module: z.enum([
    "users", "providers", "services",
    "plans", "subscriptions", "notifications", "ads",
    "settings", "auth"
  ]).optional(),
  action: z.enum([
    "create", "update", "delete", "approve", "reject",
    "suspend", "restore", "send", "cancel", "login"
  ]).optional(),
  actorId: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  search: z.string().optional(),
});

export type AuditFilterValues = z.infer<typeof auditFilterSchema>;

/** Schema used by the admin complaint status update. */
export const updateComplaintStatusSchema = z.object({
  status: z.enum(["new", "under_review", "resolved"]),
});

export type UpdateComplaintStatusFormValues = z.infer<typeof updateComplaintStatusSchema>;
