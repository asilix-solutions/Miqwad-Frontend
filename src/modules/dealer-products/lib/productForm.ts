import { z } from "zod";
import { serviceEntitySchema } from "@modules/services/schemas/serviceEntity.schema";
import type { Service, ServiceCategoryRef } from "@modules/services/service.types";
import { scopeOf, type ProductScope } from "./productBoard";

export const productFormSchema = z.object({
  name: serviceEntitySchema.shape.name,
  scope: z.enum(["general", "dealer"]),
  categories: z.array(z.object({ id: z.number(), name: z.string() })),
});

export type ProductFormValues = z.infer<typeof productFormSchema>;

export function productFormDefaults(
  product: Service | null,
  scope: ProductScope,
): ProductFormValues {
  if (!product) return { name: "", scope, categories: [] };
  return {
    name: product.name,
    scope: scopeOf(product) ?? scope,
    categories: product.categories,
  };
}

export interface ProductChanges {
  name?: string;
  scope?: ProductScope;
  addCategories?: ServiceCategoryRef[];
  removeCategories?: ServiceCategoryRef[];
}

/**
 * Only what the admin edited, against the product as it was when the form
 * opened. The live row may have been refetched since, and someone else's change
 * must not be read as an edit made here.
 */
export function changedFields(opened: Service, values: ProductFormValues): ProductChanges {
  const changes: ProductChanges = {};
  if (values.name.trim() !== opened.name) changes.name = values.name.trim();
  if (values.scope !== scopeOf(opened)) changes.scope = values.scope;
  const missingFrom = (list: ServiceCategoryRef[]) => (category: ServiceCategoryRef) =>
    !list.some((item) => item.id === category.id);
  const added = values.categories.filter(missingFrom(opened.categories));
  const removed = opened.categories.filter(missingFrom(values.categories));
  if (added.length > 0) changes.addCategories = added;
  if (removed.length > 0) changes.removeCategories = removed;
  return changes;
}
