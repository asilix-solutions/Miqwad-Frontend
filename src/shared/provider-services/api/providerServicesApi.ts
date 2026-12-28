/**
 * @file providerServicesApi.ts
 * @description Transport layer for the provider "offerings" flow, which is a
 * thin wrapper around the admin service catalog — no free-standing product
 * entity exists. Shared by every provider type (dealer, scrap, ...) — the
 * contract is caller-scoped by the JWT, identical byte-for-byte regardless
 * of provider role. Confirmed live contract (token-stripped probe):
 *  - Envelope: `{ success, message, data, errors }` on every response.
 *  - `POST/GET/PUT/DELETE /api/provider-services` — the caller's own
 *    offerings, caller-scoped by the backend from the JWT. `providerId` and
 *    `orderId` are server-derived and must never be sent on write.
 *  - `GET /api/Services` — the admin-managed service catalog (non-admin
 *    tokens get 403 on `/api/Categories` and `/Services/{id}/children`, so
 *    this list endpoint is the only source for the picker).
 *  - `POST/PUT /api/provider-services` are **multipart/form-data**:
 *    `ServiceId, Quantity, Price, Notes, IsCompatibleWith, BrandIds[],
 *    ModelIds[], Years[], Files[]` (fitment arrays per Swagger 2026-12-21).
 *    `Price` must be an integer string — the live binder rejects decimal
 *    strings under multipart; this is a confirmed backend limitation, not a
 *    frontend choice. `Files` on PUT is additive only.
 *  - Removing one existing image: `DELETE /api/provider-services/{id}/attachments/{attachmentId}`
 *    (added 2026-12-28, live-probed: 200, unknown/already-removed id → 404).
 *    The generic `DELETE /api/attachments/{id}` refuses product images with 401.
 */
import type { AxiosRequestConfig } from "axios";
import { apiClient } from "@shared/lib/axios";
import { AppError, type PaginatedResponse } from "@shared/types/api";
import { PROVIDER_SERVICE_REJECTED } from "../lib/saveError";
import { shrinkImages } from "../lib/shrinkImage";

/** Generic `{ success, message, data, errors }` envelope every endpoint returns. */
interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  errors: unknown;
}

/** One image ref on a `ProviderService`, shaped like the confirmed `/api/attachments` DTO. */
export interface RawProviderServiceAttachment {
  id: number;
  originalFileName?: string | null;
  filePath?: string | null;
  contentType?: string | null;
  [key: string]: unknown;
}

export interface RawProviderService {
  id: number;
  providerId: number;
  serviceId: number;
  serviceName: string;
  orderId: number | null;
  quantity: number;
  price: number;
  notes: string | null;
  isCompatibleWith?: string | null;
  attachments?: RawProviderServiceAttachment[] | null;
  brands?: { id: number; name: string | null }[] | null;
  models?: { id: number; name: string | null; brandId: number }[] | null;
  years?: number[] | null;
}

export interface RawServiceCategoryRef {
  id: number;
  name: string;
}

export interface RawServiceCatalogItem {
  id: number;
  name: string;
  /** `ServiceType`: a number live, its name in the Swagger example. */
  type?: number | string;
  parentServiceId: number | null;
  categories?: RawServiceCategoryRef[];
  isActive: boolean;
}

interface RawPage<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface ProviderServiceCreateInput {
  serviceId: number;
  quantity: number;
  price: number;
  notes?: string;
  isCompatibleWith?: string;
  brandIds?: number[];
  modelIds?: number[];
  years?: number[];
  files?: File[];
}

export interface ProviderServiceUpdateInput {
  quantity: number;
  price: number;
  notes?: string;
  isCompatibleWith?: string;
  brandIds?: number[];
  modelIds?: number[];
  years?: number[];
  /** Additive only — appended to whatever images the row already has. */
  files?: File[];
}

function unwrap<T>(envelope: ApiEnvelope<T>): T {
  if (!envelope.success) throw new AppError(envelope.message ?? "", PROVIDER_SERVICE_REJECTED);
  return envelope.data;
}

/**
 * Saves carry images, so the client's default 20 s limit cut them off on slow
 * connections before the upload finished.
 */
const SAVE_TIMEOUT_MS = 180_000;

/** Called with 0–100 while the request body is being sent. */
export type UploadProgressHandler = (percent: number) => void;

function saveConfig(hasFiles: boolean, onProgress?: UploadProgressHandler): AxiosRequestConfig {
  return {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: SAVE_TIMEOUT_MS,
    onUploadProgress:
      hasFiles && onProgress
        ? ({ loaded, total }) => {
            if (total) onProgress(Math.min(100, Math.floor((loaded / total) * 100)));
          }
        : undefined,
  };
}

/** Builds the shared multipart body for create/update — `serviceId` only present on create. */
function buildProviderServiceForm(
  input: ProviderServiceCreateInput | ProviderServiceUpdateInput,
  serviceId?: number,
): FormData {
  const form = new FormData();
  if (serviceId != null) form.append("ServiceId", String(serviceId));
  form.append("Quantity", String(input.quantity));
  // Confirmed live: the multipart binder rejects non-integer Price strings.
  form.append("Price", String(Math.round(input.price)));
  if (input.notes) form.append("Notes", input.notes);
  if (input.isCompatibleWith) form.append("IsCompatibleWith", input.isCompatibleWith);
  // On PUT an omitted list keeps its stored value; forms block that case (lib/fitmentClearing.ts).
  // Swagger: `BrandIds[]`, `ModelIds[]`, `Years[]` — ASP.NET binds repeated multipart keys to a list.
  for (const id of input.brandIds ?? []) form.append("BrandIds", String(id));
  for (const id of input.modelIds ?? []) form.append("ModelIds", String(id));
  for (const year of input.years ?? []) form.append("Years", String(year));
  for (const file of input.files ?? []) form.append("Files", file);
  return form;
}

/**
 * Normalises a `/provider-services` or `/Services` page envelope into
 * `PaginatedResponse`. Defensive against the live backend returning a bare
 * `data: []` (or `null`) instead of the `RawPage` shape for an empty result —
 * an empty list is a valid success, not something to throw on.
 */
function fromRawPage<T>(page: RawPage<T> | T[] | null | undefined): PaginatedResponse<T> {
  if (!page) {
    return { items: [], page: 1, pageSize: DEFAULT_PAGE_SIZE, total: 0, totalPages: 0 };
  }
  if (Array.isArray(page)) {
    return { items: page, page: 1, pageSize: DEFAULT_PAGE_SIZE, total: page.length, totalPages: page.length ? 1 : 0 };
  }
  return {
    items: page.items ?? [],
    page: page.pageNumber,
    pageSize: page.pageSize,
    total: page.totalCount,
    totalPages: page.totalPages,
  };
}

/** Backend caps PageSize at 100 ("must be between 1 and 100") — do not raise without adding real pagination. */
const DEFAULT_PAGE_SIZE = 100;

async function getCatalogPage(pageNumber: number): Promise<PaginatedResponse<RawServiceCatalogItem>> {
  const { data } = await apiClient.get<
    ApiEnvelope<RawPage<RawServiceCatalogItem> | RawServiceCatalogItem[] | null>
  >("/Services", { params: { PageNumber: pageNumber, PageSize: DEFAULT_PAGE_SIZE } });
  return fromRawPage(unwrap(data));
}

export const providerServicesApi = {
  list: async (): Promise<PaginatedResponse<RawProviderService>> => {
    const { data } = await apiClient.get<ApiEnvelope<RawPage<RawProviderService> | RawProviderService[] | null>>(
      "/provider-services",
      { params: { PageNumber: 1, PageSize: DEFAULT_PAGE_SIZE } },
    );
    return fromRawPage(unwrap(data));
  },

  get: async (id: number): Promise<RawProviderService> => {
    const { data } = await apiClient.get<ApiEnvelope<RawProviderService>>(`/provider-services/${id}`);
    return unwrap(data);
  },

  create: async (
    input: ProviderServiceCreateInput,
    onProgress?: UploadProgressHandler,
  ): Promise<RawProviderService> => {
    const files = await shrinkImages(input.files ?? []);
    const form = buildProviderServiceForm({ ...input, files }, input.serviceId);
    const { data } = await apiClient.post<ApiEnvelope<RawProviderService>>(
      "/provider-services",
      form,
      saveConfig(files.length > 0, onProgress),
    );
    return unwrap(data);
  },

  update: async (
    id: number,
    input: ProviderServiceUpdateInput,
    onProgress?: UploadProgressHandler,
  ): Promise<RawProviderService> => {
    const files = await shrinkImages(input.files ?? []);
    const form = buildProviderServiceForm({ ...input, files });
    const { data } = await apiClient.put<ApiEnvelope<RawProviderService>>(
      `/provider-services/${id}`,
      form,
      saveConfig(files.length > 0, onProgress),
    );
    return unwrap(data);
  },

  remove: async (id: number): Promise<void> => {
    await apiClient.delete(`/provider-services/${id}`);
  },

  /** Deletes one image of an offering (`DELETE /api/provider-services/{id}/attachments/{attachmentId}`). */
  removeImage: async (id: number, attachmentId: number): Promise<void> => {
    await apiClient.delete(`/provider-services/${id}/attachments/${attachmentId}`);
  },

  /**
   * Removes several images one at a time, never retrying. A 404 means the image
   * is already gone, which is what the provider asked for. Resolves with the ids
   * that could not be removed (empty = all removed).
   */
  removeImages: async (id: number, attachmentIds: string[]): Promise<string[]> => {
    const failedIds: string[] = [];
    for (const attachmentId of attachmentIds) {
      try {
        await providerServicesApi.removeImage(id, Number(attachmentId));
      } catch (error) {
        if (error instanceof AppError && error.status === 404) continue;
        failedIds.push(attachmentId);
      }
    }
    return failedIds;
  },

  /** The whole catalogue: the pickers search it client-side, so a missing page hides services. */
  getCatalog: async (): Promise<PaginatedResponse<RawServiceCatalogItem>> => {
    const first = await getCatalogPage(1);
    const rest = await Promise.all(
      Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
        getCatalogPage(index + 2),
      ),
    );
    // A service added between two requests shifts the pages, so one can arrive twice.
    const byId = new Map(
      [first, ...rest].flatMap((page) => page.items).map((item) => [item.id, item]),
    );
    const items = [...byId.values()];
    return { items, page: 1, pageSize: items.length, total: items.length, totalPages: 1 };
  },
};
