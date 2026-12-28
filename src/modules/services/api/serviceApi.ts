/**
 * @file serviceApi.ts
 * @description Transport layer for the Service entity (self-join tree via
 * `parentServiceId`, real `/api/Services` CRUD). `SERVICES_SOURCE` now
 * defaults to "real"; the in-memory mock stays inert behind the flag as a
 * fallback (flip back to "mock" if the real endpoints regress) — no
 * consumer needs to change either way. Deliberately self-contained (its own
 * in-memory store, not the `src/shared/mocks/` bridge) — see the module
 * README/PR notes for the rationale: this entity has no mock-server
 * controller, so there is nothing for the always-mock prefix list in
 * `server.ts` to shrink toward, and a self-contained mock keeps the
 * eventual deletion a one-file change.
 */
import { apiClient } from "@shared/lib/axios";
import { sleep } from "@shared/lib/utils";
import type {
  RawService,
  RawServiceDetails,
  Service,
  ServiceDetails,
} from "@modules/services/service.types";
import { AppError, type PaginatedResponse } from "@shared/types/api";
import {
  adaptRawService,
  adaptRawServiceDetails,
  buildServiceCreatePayload,
  buildServiceUpdatePayload,
  type ServiceUpdateInput,
  type ServicesCreateInput,
  type ServiceWriteInput,
} from "../lib/serviceAdapter";
import type { ApiEnvelope, RawCategoriesPage as RawServicesPage } from "../lib/categoryAdapter";

/**
 * Flip back to "mock" only as a fallback. Mirrors `SERVICES_SOURCE`-style
 * flags elsewhere. Declared `let` (never reassigned) rather than `const` —
 * TS narrows an exported literal-initialized `const` to its initializer
 * type at every read site in this file, which would make the `=== "mock"`
 * branches below a type error once this flips to "real".
 */
// eslint-disable-next-line prefer-const
export let SERVICES_SOURCE: "mock" | "real" = "real";

export interface ServicesQuery {
  isActive?: boolean;
  pageNumber?: number;
  pageSize?: number;
}

/** Backend's hard cap on `PageSize` for `/api/Services` (1–100). */
const SERVICES_MAX_PAGE_SIZE = 100;

/** `code` when an update stopped before the PUT: the service is unchanged. */
export const SERVICE_UPDATE_NOT_SENT = "SERVICE_UPDATE_NOT_SENT";

function unwrap<T>(envelope: ApiEnvelope<T>): T {
  if (!envelope.success) throw new Error(envelope.message || "Request failed");
  return envelope.data;
}

/**
 * PUT/DELETE on `/api/Services` are assumed to follow the same 204-safe
 * write pattern confirmed live for `/api/Categories` (see `categoriesApi.ts`)
 * until a live probe says otherwise — an empty body on a successful write
 * must not be unwrapped as an envelope, or edit/delete would false-fail.
 */
function unwrapVoid(status: number, body: ApiEnvelope<unknown> | "" | null | undefined): void {
  if (status === 204 || body === "" || body === null || body === undefined) return;
  unwrap(body);
}

// ── In-memory mock store ────────────────────────────────────────────────────

let mockSeq = 6;
const mockServices: RawService[] = [
  { id: 1, name: "صيانة عامة", type: 7, parentServiceId: null, isActive: true, createdAt: "2026-01-01T00:00:00.000Z" },
  { id: 2, name: "تغيير زيت", type: 7, parentServiceId: 1, isActive: true, createdAt: "2026-01-02T00:00:00.000Z" },
  { id: 3, name: "صيانة دورية", type: 7, parentServiceId: 1, isActive: true, createdAt: "2026-01-02T00:00:00.000Z" },
  { id: 4, name: "كهرباء السيارات", type: 7, parentServiceId: null, isActive: true, createdAt: "2026-01-03T00:00:00.000Z" },
  { id: 5, name: "فحص البطارية", type: 7, parentServiceId: 4, isActive: true, createdAt: "2026-01-03T00:00:00.000Z" },
];

async function mockList(params?: ServicesQuery): Promise<PaginatedResponse<Service>> {
  await sleep(250);
  const filtered = mockServices.filter((s) =>
    params?.isActive === undefined ? true : (s.isActive ?? true) === params.isActive,
  );
  const items = filtered.map(adaptRawService);
  return { items, page: 1, pageSize: items.length, total: items.length, totalPages: 1 };
}

async function mockGet(id: number): Promise<Service> {
  await sleep(150);
  const raw = mockServices.find((s) => s.id === id);
  if (!raw) throw new Error("Service not found");
  return adaptRawService(raw);
}

async function mockCreate(input: ServiceWriteInput): Promise<Service> {
  await sleep(250);
  const raw: RawService = {
    id: mockSeq++,
    name: input.name,
    type: input.type ?? 7,
    parentServiceId: input.parentServiceId,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  mockServices.push(raw);
  return adaptRawService(raw);
}

async function mockGetDetails(id: number): Promise<ServiceDetails> {
  const service = await mockGet(id);
  const childrenCount = mockServices.filter((s) => s.parentServiceId === id).length;
  return { ...service, canDelete: childrenCount === 0, childrenCount, offersCount: 0, users: [] };
}

async function mockUpdate(id: number, input: ServiceUpdateInput & { isActive?: boolean }): Promise<void> {
  await sleep(250);
  const raw = mockServices.find((s) => s.id === id);
  if (!raw) throw new Error("Service not found");
  if (input.name !== undefined) raw.name = input.name;
  if (input.parentServiceId !== undefined) raw.parentServiceId = input.parentServiceId;
  if (input.type !== undefined) raw.type = input.type;
  if (input.isActive !== undefined) raw.isActive = input.isActive;
}

async function mockRemove(id: number): Promise<void> {
  await sleep(200);
  const index = mockServices.findIndex((s) => s.id === id);
  if (index === -1) throw new Error("Service not found");
  mockServices.splice(index, 1);
}

// ── Real backend calls (live now that SERVICES_SOURCE = "real") ────────────

async function realList(params?: ServicesQuery): Promise<PaginatedResponse<Service>> {
  const { data } = await apiClient.get<ApiEnvelope<RawServicesPage>>("/Services", {
    params: {
      IsActive: params?.isActive,
      PageNumber: params?.pageNumber,
      PageSize: params?.pageSize,
    },
  });
  const page = unwrap(data);
  return {
    items: page.items.map(adaptRawService),
    page: page.pageNumber,
    pageSize: page.pageSize,
    total: page.totalCount,
    totalPages: page.totalPages,
  };
}

/**
 * Fetches the COMPLETE flat service list by walking every page at the
 * backend's max `PageSize` (100). The self-join tree is assembled
 * client-side over all rows, so a single capped call would silently
 * truncate — and wrongly promote children whose parent fell off the page
 * to roots — the moment services exceed one page. Drives the loop from the
 * server's reported `totalPages` so it keeps working past 100 rows.
 */
async function realListAll(params?: ServicesQuery): Promise<PaginatedResponse<Service>> {
  const first = await realList({ ...params, pageNumber: 1, pageSize: SERVICES_MAX_PAGE_SIZE });
  const items = [...first.items];
  for (let pageNumber = 2; pageNumber <= first.totalPages; pageNumber += 1) {
    const next = await realList({ ...params, pageNumber, pageSize: SERVICES_MAX_PAGE_SIZE });
    items.push(...next.items);
  }
  return { items, page: 1, pageSize: items.length, total: first.total, totalPages: 1 };
}

async function realGet(id: number): Promise<Service> {
  const { data } = await apiClient.get<ApiEnvelope<RawService>>(`/Services/${id}`);
  return adaptRawService(unwrap(data));
}

async function realGetDetails(id: number): Promise<ServiceDetails> {
  const { data } = await apiClient.get<ApiEnvelope<RawServiceDetails>>(`/Services/${id}`);
  return adaptRawServiceDetails(unwrap(data));
}

/** All or nothing: one rejected name means none are created. Answers in the order sent. */
async function realCreateMany(input: ServicesCreateInput): Promise<Service[]> {
  const { data } = await apiClient.post<ApiEnvelope<RawService[]>>(
    "/Services",
    buildServiceCreatePayload(input),
  );
  return unwrap(data).map(adaptRawService);
}

async function realCreate({ name, ...rest }: ServiceWriteInput): Promise<Service> {
  return (await realCreateMany({ ...rest, names: [name] }))[0];
}

/** Reads the stored service first, so the PUT can resend what the form does not edit. */
async function readForUpdate(id: number): Promise<RawService> {
  try {
    const { data } = await apiClient.get<ApiEnvelope<RawService>>(`/Services/${id}`);
    return unwrap(data);
  } catch (error) {
    // A 4xx explains itself (deleted, no permission); anything else is a failed read.
    if (error instanceof AppError && error.status !== undefined && error.status < 500) throw error;
    throw new AppError("Service could not be read before saving", SERVICE_UPDATE_NOT_SENT);
  }
}

async function realUpdate(id: number, input: ServiceUpdateInput): Promise<void> {
  const payload = buildServiceUpdatePayload(await readForUpdate(id), input);
  if (!payload) throw new AppError("Service categories are unknown", SERVICE_UPDATE_NOT_SENT);
  const { status, data } = await apiClient.put<ApiEnvelope<RawService> | "">(
    `/Services/${id}`,
    payload,
  );
  unwrapVoid(status, data);
}

async function realRemove(id: number): Promise<void> {
  const { status, data } = await apiClient.delete<ApiEnvelope<unknown> | "">(`/Services/${id}`);
  unwrapVoid(status, data);
}

// ── Public API — same signatures regardless of source ───────────────────────

export const serviceApi = {
  list: (params?: ServicesQuery): Promise<PaginatedResponse<Service>> =>
    SERVICES_SOURCE === "mock" ? mockList(params) : realList(params),

  /**
   * Complete flat list across all pages — the only safe source for
   * `buildServiceTree`. Mock store is already whole, so it maps to
   * `mockList`.
   */
  listAll: (params?: ServicesQuery): Promise<PaginatedResponse<Service>> =>
    SERVICES_SOURCE === "mock" ? mockList(params) : realListAll(params),

  get: (id: number): Promise<Service> => (SERVICES_SOURCE === "mock" ? mockGet(id) : realGet(id)),

  /** With who offers it and whether it can be deleted (admin only). */
  getDetails: (id: number): Promise<ServiceDetails> =>
    SERVICES_SOURCE === "mock" ? mockGetDetails(id) : realGetDetails(id),

  createMany: (input: ServicesCreateInput): Promise<Service[]> =>
    SERVICES_SOURCE === "mock"
      ? Promise.all(input.names.map((name) => mockCreate({ ...input, name })))
      : realCreateMany(input),

  create: (input: ServiceWriteInput): Promise<Service> =>
    SERVICES_SOURCE === "mock" ? mockCreate(input) : realCreate(input),

  update: (id: number, input: ServiceUpdateInput): Promise<void> =>
    SERVICES_SOURCE === "mock" ? mockUpdate(id, input) : realUpdate(id, input),

  remove: (id: number): Promise<void> => (SERVICES_SOURCE === "mock" ? mockRemove(id) : realRemove(id)),
};
