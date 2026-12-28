/** Rules of the add and edit forms: the growing list of names and what is wrong with each. */
import { z } from "zod";
import { serviceEntitySchema } from "@modules/services/schemas/serviceEntity.schema";
import { resolveServiceSaveError } from "@modules/services/lib/serviceSaveError";
import type { ServiceUpdateInput } from "@modules/services/lib/serviceAdapter";
import type { Service } from "@modules/services/service.types";
import type { ProviderServiceSaveError } from "@shared/provider-services/lib/saveError";
import { AppError } from "@shared/types/api";

const NAME_MAX = 150;

export type NameProblem = "tooLong" | "repeated" | "taken";

/** The backend compares names ignoring case; extra spaces are never meant. */
const nameKey = (name: string) => cleanName(name).toLowerCase();

export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function filledNames(names: string[]): string[] {
  return names.map(cleanName).filter(Boolean);
}

/** Drops emptied lines and keeps one empty line at the end to type the next name in. */
export function withBlankLine(names: string[]): string[] {
  return [...names.filter((name) => name.trim() !== ""), ""];
}

/** Active names of one type: the backend allows the same name once in each type. */
export function takenNames(services: Service[], type: number, exceptId?: number): Set<string> {
  return new Set(
    services
      .filter((service) => service.isActive && service.type === type && service.id !== exceptId)
      .map((service) => nameKey(service.name)),
  );
}

/** One entry per name, null when it is fine. A repeated name is flagged from its second use. */
export function nameProblems(names: string[], taken: ReadonlySet<string>): (NameProblem | null)[] {
  const seen = new Set<string>();
  return names.map((name) => {
    const key = nameKey(name);
    if (!key) return null;
    if (cleanName(name).length > NAME_MAX) return "tooLong";
    if (taken.has(key)) return "taken";
    if (seen.has(key)) return "repeated";
    seen.add(key);
    return null;
  });
}

export const editNameSchema = z.object({
  name: serviceEntitySchema.shape.name,
  parentId: z.number().nullable(),
  categories: z.array(z.object({ id: z.number(), name: z.string() })),
});

export type EditNameValues = z.infer<typeof editNameSchema>;

/**
 * Only what the admin edited, against the values the form opened with, so a
 * change someone else saved meanwhile is not undone.
 */
export function nameChanges(opened: EditNameValues, values: EditNameValues): ServiceUpdateInput {
  const changes: ServiceUpdateInput = {};
  const name = cleanName(values.name);
  if (name !== opened.name) changes.name = name;
  if (values.parentId !== opened.parentId) changes.parentServiceId = values.parentId;
  const idsIn = (list: EditNameValues["categories"]) => new Set(list.map(({ id }) => id));
  const before = idsIn(opened.categories);
  const after = idsIn(values.categories);
  const added = [...after].filter((id) => !before.has(id));
  const removed = [...before].filter((id) => !after.has(id));
  if (added.length > 0) changes.addCategoryIds = added;
  if (removed.length > 0) changes.removeCategoryIds = removed;
  return changes;
}

/** Backend reason first; the fallbacks speak of names instead of a provider's offering. */
export function resolveNameError(error: unknown): ProviderServiceSaveError {
  const resolved = resolveServiceSaveError(error);
  if (!(error instanceof AppError)) return resolved;
  if (error.status === 409) return { ...resolved, fallbackKey: "serviceNames.errors.conflict" };
  if (error.status === 404) return { ...resolved, fallbackKey: "serviceNames.errors.notFound" };
  return resolved;
}
