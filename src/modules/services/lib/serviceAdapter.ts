/**
 * @file serviceAdapter.ts
 * @description Single translation boundary for the Service entity
 * (self-join tree via `parentServiceId`). When `/api/Services` goes live,
 * only `serviceApi`'s `SERVICES_SOURCE` flag flips; these adapter shapes —
 * and every consumer built on top of the internal `Service` type — stay
 * unchanged. Mirrors the `categoryAdapter.ts` pattern from PR #25.
 */
import {
  SERVICE_TYPE_GENERAL,
  type RawService,
  type RawServiceDetails,
  type Service,
  type ServiceDetails,
} from "@modules/services/service.types";

export interface ServiceWriteInput {
  name: string;
  parentServiceId: number | null;
  /** `ServiceType` code. Omitted: General on create, unchanged on update. */
  type?: number;
  categoryIds?: number[];
}

/**
 * What an edit changes. Categories are given as additions and removals, applied
 * to the list stored at save time, so a link someone else made is not dropped.
 */
export interface ServiceUpdateInput extends Partial<Omit<ServiceWriteInput, "categoryIds">> {
  addCategoryIds?: number[];
  removeCategoryIds?: number[];
}

export interface ServiceUpdatePayload extends ServiceWriteInput {
  categoryIds: number[];
}

/** `ServiceType` names in wire order (1–7). */
const SERVICE_TYPE_NAMES = [
  "Admin",
  "Dealer",
  "WorkshopOwner",
  "SalvageSpecialist",
  "TowTruckDriver",
  "Driver",
  "General",
];

function serviceTypeCode(type: RawService["type"]): number | undefined {
  if (typeof type === "number") return type;
  const index = SERVICE_TYPE_NAMES.indexOf(type ?? "");
  return index === -1 ? undefined : index + 1;
}

/**
 * Adapts one raw backend service into the internal `Service` shape.
 * Never throws — falls back to neutral defaults so a malformed item can't
 * crash a tree render.
 */
export function adaptRawService(raw: RawService): Service {
  return {
    id: raw.id,
    name: raw.name ?? "",
    parentServiceId: raw.parentServiceId ?? null,
    type: serviceTypeCode(raw.type) ?? null,
    categories: (raw.categories ?? []).map(({ id, name }) => ({ id, name: name ?? "" })),
    isActive: raw.isActive ?? true,
    isInUse: raw.isInUse ?? false,
    createdAt: raw.createdAt,
  };
}

export function adaptRawServiceDetails(raw: RawServiceDetails): ServiceDetails {
  return {
    ...adaptRawService(raw),
    canDelete: raw.canDelete ?? !raw.isInUse,
    childrenCount: raw.usage?.childServicesCount ?? 0,
    offersCount: raw.usage?.providerServicesCount ?? 0,
    users: (raw.usage?.users ?? []).map((user) => ({
      name: user.userName ?? "",
      address: user.address?.description || user.address?.title || "",
      offersCount: user.providerServicesCount ?? 0,
    })),
  };
}

/** Several names created together under the same type, parent and categories. */
export interface ServicesCreateInput extends Omit<ServiceWriteInput, "name"> {
  names: string[];
}

/** POST body: the backend creates one service per name; `name` is only accepted on PUT. */
export interface ServiceCreatePayload {
  serviceNames: string[];
  type: number;
  parentServiceId: number | null;
  categoryIds?: number[];
}

/** Builds the create body. `type` is required by the backend; General unless the caller picks one. */
export function buildServiceCreatePayload(input: ServicesCreateInput): ServiceCreatePayload {
  return {
    serviceNames: input.names,
    type: input.type ?? SERVICE_TYPE_GENERAL,
    parentServiceId: input.parentServiceId,
    ...(input.categoryIds?.length ? { categoryIds: input.categoryIds } : {}),
  };
}

/**
 * Builds the update body on top of the stored service. The PUT replaces
 * `categoryIds` and `parentServiceId`, so whatever the form does not edit has to
 * be sent back or the backend removes it. Returns null when the stored
 * categories are unknown, because saving would then unlink them.
 */
export function buildServiceUpdatePayload(
  current: RawService,
  changes: ServiceUpdateInput,
): ServiceUpdatePayload | null {
  if (!Array.isArray(current.categories)) return null;
  const removed = new Set(changes.removeCategoryIds);
  const kept = current.categories.map(({ id }) => id).filter((id) => !removed.has(id));
  return {
    name: changes.name ?? current.name,
    type: changes.type ?? serviceTypeCode(current.type),
    parentServiceId:
      changes.parentServiceId !== undefined
        ? changes.parentServiceId
        : (current.parentServiceId ?? null),
    categoryIds: [...new Set([...kept, ...(changes.addCategoryIds ?? [])])],
  };
}

/**
 * Assembles a flat Service list into a self-join tree via `parentServiceId`.
 * Same shape/logic as `categoryTree.ts`'s `getCategoryTree`, operating on
 * `parentServiceId` instead of `parentId`, with no provider-type scoping
 * (the Service entity carries none) and no explicit sort field (falls back
 * to stable insertion order).
 */
export function buildServiceTree(flat: Service[]): Service[] {
  const nodeMap = new Map<number, Service>();
  for (const service of flat) {
    nodeMap.set(service.id, { ...service, children: [] });
  }

  const roots: Service[] = [];
  for (const node of nodeMap.values()) {
    if (node.parentServiceId === null) {
      roots.push(node);
    } else {
      const parent = nodeMap.get(node.parentServiceId);
      if (parent) {
        parent.children!.push(node);
      } else {
        roots.push(node);
      }
    }
  }

  return roots;
}
