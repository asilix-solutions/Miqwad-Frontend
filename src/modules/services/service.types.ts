/**
 * @file service.types.ts
 * @description Domain types for the Service ENTITY — a self-join tree
 * (`parentServiceId`), distinct from the flat admin-managed `ServiceCategory`
 * in `types.ts` and from the legacy category-scoped `Service` also declared
 * there (`nameAr/nameEn/categoryId/basePrice`, consumed by
 * `adminApi.getServices`). Deliberately kept in its own file/type namespace
 * to avoid colliding with that legacy `Service` export — see
 * `serviceAdapter.ts` for the migration note and `README`/PR notes for the
 * naming cleanup this leaves for later.
 *
 * Backend model (per architect brief, no live Swagger section yet):
 *   Service { id, name, parentServiceId: number|null, isActive, createdAt }
 * linked to Category many-to-many via `/api/Categories/{id}/services`.
 */

/**
 * Backend `ServiceType`: which provider role may offer the service. Only the
 * values the web writes are named here; 7 (General) means every provider.
 */
export const SERVICE_TYPE_GENERAL = 7;
export const SERVICE_TYPE_DEALER = 2;
export const SERVICE_TYPE_WORKSHOP = 3;
export const SERVICE_TYPE_SALVAGE = 4;

export interface ServiceCategoryRef {
  id: number;
  name: string;
}

/** Defensive raw shape — mirrors the expected backend contract. */
export interface RawService {
  id: number;
  name: string;
  /** Number on the live API; Swagger documents the enum name ("General"). */
  type?: number | string;
  parentServiceId?: number | null;
  categories?: { id: number; name?: string | null }[] | null;
  isActive?: boolean;
  /** A provider offers it or it has sub-services: no delete, no type change. */
  isInUse?: boolean;
  createdAt?: string;
  [key: string]: unknown;
}

/** A service taxonomy node (self-join tree), distinct from PricedService (the priced offering). */
export interface Service {
  id: number;
  name: string;
  parentServiceId: number | null;
  /** `ServiceType` code; null when the backend sent none or an unknown name. */
  type: number | null;
  categories: ServiceCategoryRef[];
  isActive: boolean;
  isInUse: boolean;
  createdAt?: string;
  children?: Service[];
}

/** What only `GET /Services/{id}` (admin) adds. */
export interface RawServiceDetails extends RawService {
  canDelete?: boolean;
  usage?: {
    providerServicesCount?: number;
    childServicesCount?: number;
    users?:
      | {
          userName?: string | null;
          address?: { title?: string | null; description?: string | null } | null;
          providerServicesCount?: number;
        }[]
      | null;
  } | null;
}

/** A provider offering the service. The backend sends no user id. */
export interface ServiceUser {
  name: string;
  address: string;
  offersCount: number;
}

export interface ServiceDetails extends Service {
  canDelete: boolean;
  /** Counts inactive sub-services too, so it can exceed what a tree shows. */
  childrenCount: number;
  /** Offerings of this service, inactive ones included. */
  offersCount: number;
  users: ServiceUser[];
}
