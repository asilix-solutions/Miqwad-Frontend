/**
 * @file subscriptionsApi.ts
 * @description Real-backend API layer for `/api/SubscriptionPlans` and
 * `/api/ProviderSubscriptions`. Envelope-aware
 * (`{ success, message, data, errors }`) — the unwrap + `fromRawPage`
 * pattern mirrors `src/modules/orders/api/ordersApi.ts` (those helpers are
 * not exported there, so they are reproduced here precisely).
 *
 * READ endpoints return date-time strings WITHOUT a 'Z'/offset; they are
 * true UTC, so every read date is normalised with a trailing 'Z' here before
 * it leaves the api layer (isolated in `asUtcTimestamp`).
 *
 * Plans: full CRUD except DELETE (no such endpoint). Activate/deactivate are
 * dedicated PATCH routes. Provider subscriptions: read + admin grant.
 */
import { apiClient } from "@shared/lib/axios";
import { asUtcTimestamp } from "@shared/lib/utcTimestamp";
import { AppError, type PaginatedResponse } from "@shared/types/api";
import type { ApiEnvelope } from "@modules/services/lib/categoryAdapter";
import type {
  SubscriptionPlan,
  SubscriptionPlanWritePayload,
  ProviderSubscription,
  ProviderPlanDetails,
  GrantSubscriptionPayload,
  SubscriberOption,
} from "../types";

interface RawPage<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface SubscriptionListParams {
  pageNumber?: number;
  pageSize?: number;
}

const DEFAULT_PAGE_SIZE = 100;

export const WORKSHOP_ROLE_ID = 3;
export const SALVAGE_ROLE_ID = 4;

function unwrap<T>(envelope: ApiEnvelope<T>): T {
  if (!envelope.success) throw new Error(envelope.message || "Request failed");
  return envelope.data;
}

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

function adaptPlan(raw: SubscriptionPlan): SubscriptionPlan {
  return {
    ...raw,
    createdAt: asUtcTimestamp(raw.createdAt),
    updatedAt: raw.updatedAt && asUtcTimestamp(raw.updatedAt),
  };
}

function adaptProviderSubscription(raw: ProviderSubscription): ProviderSubscription {
  return {
    ...raw,
    startDate: asUtcTimestamp(raw.startDate),
    endDate: raw.endDate && asUtcTimestamp(raw.endDate),
    createdAt: asUtcTimestamp(raw.createdAt),
    updatedAt: raw.updatedAt && asUtcTimestamp(raw.updatedAt),
  };
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/** Plan DTO read defensively — see {@link ProviderPlanDetails}. */
function adaptPlanDetails(raw: Record<string, unknown>, id: number): ProviderPlanDetails {
  return {
    id,
    name: textOrNull(raw.name),
    description: textOrNull(raw.description),
    price: finiteOrNull(raw.price),
    taxAmount: finiteOrNull(raw.taxAmount),
    totalPrice: finiteOrNull(raw.totalPrice),
    durationInDays: finiteOrNull(raw.durationInDays),
  };
}

export const subscriptionsApi = {
  // ── Subscription Plans ────────────────────────────────────────────────────

  listPlans: async (
    params: SubscriptionListParams = {},
  ): Promise<PaginatedResponse<SubscriptionPlan>> => {
    const { data } = await apiClient.get<
      ApiEnvelope<RawPage<SubscriptionPlan> | SubscriptionPlan[] | null>
    >("/SubscriptionPlans", {
      params: {
        PageNumber: params.pageNumber ?? 1,
        PageSize: Math.min(params.pageSize ?? DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE),
      },
    });
    const page = fromRawPage(unwrap(data));
    return { ...page, items: page.items.map(adaptPlan) };
  },

  getPlan: async (id: number): Promise<SubscriptionPlan> => {
    const { data } = await apiClient.get<ApiEnvelope<SubscriptionPlan>>(
      `/SubscriptionPlans/${id}`,
    );
    return adaptPlan(unwrap(data));
  },

  createPlan: async (payload: SubscriptionPlanWritePayload): Promise<SubscriptionPlan> => {
    const { data } = await apiClient.post<ApiEnvelope<SubscriptionPlan>>(
      "/SubscriptionPlans",
      payload,
    );
    return adaptPlan(unwrap(data));
  },

  updatePlan: async (
    id: number,
    payload: SubscriptionPlanWritePayload,
  ): Promise<SubscriptionPlan> => {
    const { data } = await apiClient.put<ApiEnvelope<SubscriptionPlan>>(
      `/SubscriptionPlans/${id}`,
      payload,
    );
    return adaptPlan(unwrap(data));
  },

  activatePlan: async (id: number): Promise<void> => {
    await apiClient.patch(`/SubscriptionPlans/${id}/activate`);
  },

  deactivatePlan: async (id: number): Promise<void> => {
    await apiClient.patch(`/SubscriptionPlans/${id}/deactivate`);
  },

  // ── Provider Subscriptions (admin) ────────────────────────────────────────

  listProviderSubscriptions: async (
    params: SubscriptionListParams = {},
  ): Promise<PaginatedResponse<ProviderSubscription>> => {
    const { data } = await apiClient.get<
      ApiEnvelope<RawPage<ProviderSubscription> | ProviderSubscription[] | null>
    >("/ProviderSubscriptions", {
      params: {
        PageNumber: params.pageNumber ?? 1,
        PageSize: Math.min(params.pageSize ?? DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE),
      },
    });
    const page = fromRawPage(unwrap(data));
    return { ...page, items: page.items.map(adaptProviderSubscription) };
  },

  getProviderSubscription: async (id: number): Promise<ProviderSubscription> => {
    const { data } = await apiClient.get<ApiEnvelope<ProviderSubscription>>(
      `/ProviderSubscriptions/${id}`,
    );
    return adaptProviderSubscription(unwrap(data));
  },

  /** `POST /api/ProviderSubscriptions` — active, but not paid (no invoice). */
  grantSubscription: async (payload: GrantSubscriptionPayload): Promise<void> => {
    const { data } = await apiClient.post<ApiEnvelope<unknown>>("/ProviderSubscriptions", payload);
    unwrap(data);
  },

  /** One user's active subscription for the admin; 404 = none. */
  getUserActiveSubscription: async (userId: number): Promise<ProviderSubscription | null> => {
    try {
      const { data } = await apiClient.get<ApiEnvelope<ProviderSubscription | null>>(
        `/ProviderSubscriptions/active/${userId}`,
      );
      const sub = unwrap(data);
      return sub ? adaptProviderSubscription(sub) : null;
    } catch (err) {
      if (err instanceof AppError && err.status === 404) return null;
      throw err;
    }
  },

  /**
   * Every workshop owner and salvage specialist, for the grant dialog's picker.
   * `FilterValue` takes several values for non-text fields (docs, pagination §3).
   */
  listSubscribers: async (): Promise<SubscriberOption[]> => {
    const subscribers: SubscriberOption[] = [];
    for (let pageNumber = 1; ; pageNumber += 1) {
      const { data } = await apiClient.get<ApiEnvelope<RawPage<SubscriberOption> | null>>("/Users", {
        params: {
          PageNumber: pageNumber,
          PageSize: DEFAULT_PAGE_SIZE,
          FilterBy: "roleId",
          FilterValue: `${WORKSHOP_ROLE_ID},${SALVAGE_ROLE_ID}`,
        },
      });
      const page = fromRawPage(unwrap(data));
      subscribers.push(...page.items);
      if (pageNumber >= page.totalPages) return subscribers;
    }
  },

  // ── Provider self-service (current user's own subscription) ───────────────

  /**
   * `GET /api/ProviderSubscriptions/active` — the signed-in provider's active
   * subscription (user taken from the JWT). "No active subscription" is
   * returned as `null`, whether the backend answers 404 or 200 with
   * `data: null` (which of the two it uses is not live-verified yet).
   */
  getMyActiveSubscription: async (): Promise<ProviderSubscription | null> => {
    try {
      const { data } = await apiClient.get<ApiEnvelope<ProviderSubscription | null>>(
        "/ProviderSubscriptions/active",
      );
      const sub = unwrap(data);
      return sub ? adaptProviderSubscription(sub) : null;
    } catch (err) {
      if (err instanceof AppError && err.status === 404) return null;
      throw err;
    }
  },

  /**
   * `GET /api/ProviderSubscriptions/user/{userId}` — every subscription of
   * one user (history). Used for the signed-in provider's own id only.
   */
  listUserSubscriptions: async (
    userId: number,
    params: SubscriptionListParams = {},
  ): Promise<PaginatedResponse<ProviderSubscription>> => {
    const { data } = await apiClient.get<
      ApiEnvelope<RawPage<ProviderSubscription> | ProviderSubscription[] | null>
    >(`/ProviderSubscriptions/user/${userId}`, {
      params: {
        PageNumber: params.pageNumber ?? 1,
        PageSize: Math.min(params.pageSize ?? DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE),
      },
    });
    const page = fromRawPage(unwrap(data));
    // Newest period first. Sorted here: SortBy field names are not verified.
    const items = page.items
      .map(adaptProviderSubscription)
      .sort((a, b) => Date.parse(b.endDate) - Date.parse(a.endDate));
    return { ...page, items };
  },

  /** `GET /api/SubscriptionPlans/{id}` read as {@link ProviderPlanDetails}. */
  getPlanDetails: async (id: number): Promise<ProviderPlanDetails> => {
    const { data } = await apiClient.get<ApiEnvelope<Record<string, unknown> | null>>(
      `/SubscriptionPlans/${id}`,
    );
    return adaptPlanDetails(unwrap(data) ?? {}, id);
  },
};
