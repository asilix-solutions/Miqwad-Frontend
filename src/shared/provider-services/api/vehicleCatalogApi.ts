/**
 * @file vehicleCatalogApi.ts
 * @description Read-only vehicle catalog (brands + their models) for the
 * provider-service fitment picker. Uses `GET /api/public/brands` because it
 * returns every brand WITH its models in one call and needs no admin role
 * (`/api/Brands` is the admin management surface). Probed live 2026-12-21:
 * 40 brands / 296 models, `{ items, pageNumber, pageSize, totalCount,
 * totalPages }` inside the usual envelope, PageSize capped at 100.
 */
import { apiClient } from "@shared/lib/axios";
import type { VehicleCatalogBrand } from "../types";

interface RawPublicBrand {
  id: number;
  name: string | null;
  image: string | null;
  models?: { id: number; name: string | null }[] | null;
}

interface RawPublicBrandsEnvelope {
  success: boolean;
  message: string;
  data: {
    items: RawPublicBrand[] | null;
    totalPages: number;
  } | null;
}

const PAGE_SIZE = 100;
/** Safety bound — the catalog is ~40 brands today, i.e. a single page. */
const MAX_PAGES = 10;

function adaptPublicBrand(raw: RawPublicBrand): VehicleCatalogBrand {
  return {
    id: raw.id,
    name: raw.name ?? "",
    image: raw.image ?? null,
    models: Array.isArray(raw.models)
      ? raw.models.map((m) => ({ id: m.id, name: m.name ?? "" }))
      : [],
  };
}

async function fetchPage(pageNumber: number) {
  const { data } = await apiClient.get<RawPublicBrandsEnvelope>("/public/brands", {
    params: { PageNumber: pageNumber, PageSize: PAGE_SIZE },
  });
  if (!data.success) throw new Error(data.message || "Request failed");
  return { items: data.data?.items ?? [], totalPages: data.data?.totalPages ?? 1 };
}

export const vehicleCatalogApi = {
  /** Every brand with its models, all pages merged. */
  listBrandsWithModels: async (): Promise<VehicleCatalogBrand[]> => {
    const first = await fetchPage(1);
    const items = [...first.items];
    const totalPages = Math.min(Math.max(1, first.totalPages), MAX_PAGES);
    for (let page = 2; page <= totalPages; page++) {
      items.push(...(await fetchPage(page)).items);
    }
    return items.map(adaptPublicBrand);
  },
};
