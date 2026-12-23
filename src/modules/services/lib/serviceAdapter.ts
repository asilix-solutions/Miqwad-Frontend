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
  type Service,
} from "@modules/services/service.types";

export interface ServiceWriteInput {
  name: string;
  parentServiceId: number | null;
}

export interface ServiceUpdatePayload extends ServiceWriteInput {
  type?: number;
  categoryIds: number[];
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
    isActive: raw.isActive ?? true,
    createdAt: raw.createdAt,
  };
}

/** Builds the create body. `type` is required by the backend; new services are General. */
export function buildServiceCreatePayload(
  input: ServiceWriteInput,
): ServiceWriteInput & { type: number } {
  return {
    name: input.name,
    type: SERVICE_TYPE_GENERAL,
    parentServiceId: input.parentServiceId,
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
  changes: Partial<ServiceWriteInput>,
): ServiceUpdatePayload | null {
  if (!Array.isArray(current.categories)) return null;
  return {
    name: changes.name ?? current.name,
    type: current.type,
    parentServiceId:
      changes.parentServiceId !== undefined
        ? changes.parentServiceId
        : (current.parentServiceId ?? null),
    categoryIds: current.categories.map((category) => category.id),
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
