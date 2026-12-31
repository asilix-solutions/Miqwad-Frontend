/**
 * @file useSubscriptionQueries.ts
 * @description TanStack Query key-factory + hooks for the admin Subscriptions
 * section (Subscription Plans + Provider Subscriptions). Server-state only —
 * no Redux slice. Hooks are silent (no toasts; UI shows feedback).
 *
 * Plans: read + create + update + activate/deactivate. There is NO delete
 * (no backend endpoint). Provider subscriptions: read + admin grant (no
 * cancel/update endpoint exists on the backend).
 */
import {
  useMutation,
  useQuery,
  useQueryClient,
  keepPreviousData,
  type QueryKey,
} from "@tanstack/react-query";
import type { PaginatedResponse } from "@shared/types/api";
import { subscriptionsApi, type SubscriptionListParams } from "../api/subscriptionsApi";
import type {
  GrantSubscriptionPayload,
  SubscriptionPlan,
  SubscriptionPlanWritePayload,
} from "../types";

export const subscriptionKeys = {
  all: ["subscriptions"] as const,

  plans: () => [...subscriptionKeys.all, "plans"] as const,
  planList: (params: SubscriptionListParams = {}) =>
    [...subscriptionKeys.plans(), "list", params] as const,
  plan: (id: number) => [...subscriptionKeys.plans(), "detail", id] as const,

  providerSubscriptions: () =>
    [...subscriptionKeys.all, "providerSubscriptions"] as const,
  providerSubscriptionList: (params: SubscriptionListParams = {}) =>
    [...subscriptionKeys.providerSubscriptions(), "list", params] as const,
  providerSubscription: (id: number) =>
    [...subscriptionKeys.providerSubscriptions(), "detail", id] as const,
  userActive: (userId: number) =>
    [...subscriptionKeys.providerSubscriptions(), "active", userId] as const,
  subscribers: () => [...subscriptionKeys.all, "subscribers"] as const,
};

// ── Subscription Plans ──────────────────────────────────────────────────────

export function useSubscriptionPlans(params: SubscriptionListParams = {}) {
  return useQuery({
    queryKey: subscriptionKeys.planList(params),
    queryFn: () => subscriptionsApi.listPlans(params),
    placeholderData: keepPreviousData,
  });
}

export function useSubscriptionPlan(id: number) {
  return useQuery({
    queryKey: subscriptionKeys.plan(id),
    queryFn: () => subscriptionsApi.getPlan(id),
    enabled: Number.isFinite(id) && id > 0,
  });
}

export function useCreatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: SubscriptionPlanWritePayload) => subscriptionsApi.createPlan(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plans() });
    },
  });
}

export function useUpdatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: SubscriptionPlanWritePayload }) =>
      subscriptionsApi.updatePlan(id, payload),
    onSuccess: (_data, { id }) => {
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plans() });
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plan(id) });
    },
  });
}

export function useActivatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => subscriptionsApi.activatePlan(id),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plans() });
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plan(id) });
    },
  });
}

export function useDeactivatePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => subscriptionsApi.deactivatePlan(id),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plans() });
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plan(id) });
    },
  });
}

interface TogglePlanActiveVars {
  id: number;
  /** Target state after the toggle. */
  isActive: boolean;
}

interface TogglePlanActiveContext {
  previous: [QueryKey, PaginatedResponse<SubscriptionPlan> | undefined][];
}

/**
 * Optimistic activate/deactivate toggle for a plan's `isActive` flag. Calls
 * the dedicated PATCH `/activate` | `/deactivate` route (never PUT), flips the
 * flag across every cached plan list immediately, and rolls every affected
 * cache entry back on failure. UI owns the toast.
 */
export function useTogglePlanActive() {
  const qc = useQueryClient();
  return useMutation<void, unknown, TogglePlanActiveVars, TogglePlanActiveContext>({
    mutationFn: ({ id, isActive }) =>
      isActive ? subscriptionsApi.activatePlan(id) : subscriptionsApi.deactivatePlan(id),
    onMutate: async ({ id, isActive }) => {
      await qc.cancelQueries({ queryKey: subscriptionKeys.plans() });
      const previous = qc.getQueriesData<PaginatedResponse<SubscriptionPlan>>({
        queryKey: subscriptionKeys.plans(),
      });
      qc.setQueriesData<PaginatedResponse<SubscriptionPlan>>(
        { queryKey: subscriptionKeys.plans() },
        (old) =>
          old && {
            ...old,
            items: old.items.map((item) =>
              item.id === id ? { ...item, isActive } : item,
            ),
          },
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      context?.previous.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: subscriptionKeys.plans() });
    },
  });
}

// ── Provider Subscriptions (admin) ──────────────────────────────────────

export function useProviderSubscriptions(params: SubscriptionListParams = {}) {
  return useQuery({
    queryKey: subscriptionKeys.providerSubscriptionList(params),
    queryFn: () => subscriptionsApi.listProviderSubscriptions(params),
    placeholderData: keepPreviousData,
  });
}

export function useProviderSubscription(id: number) {
  return useQuery({
    queryKey: subscriptionKeys.providerSubscription(id),
    queryFn: () => subscriptionsApi.getProviderSubscription(id),
    enabled: Number.isFinite(id) && id > 0,
  });
}

/** Workshops and salvage specialists for the grant dialog. */
export function useSubscribers() {
  return useQuery({
    queryKey: subscriptionKeys.subscribers(),
    queryFn: subscriptionsApi.listSubscribers,
  });
}

/** Active subscription of the picked provider; `null` = none. */
export function useUserActiveSubscription(userId: number | null) {
  return useQuery({
    queryKey: subscriptionKeys.userActive(userId ?? 0),
    queryFn: () => subscriptionsApi.getUserActiveSubscription(userId ?? 0),
    enabled: userId !== null,
    retry: false,
  });
}

export function useGrantSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: GrantSubscriptionPayload) => subscriptionsApi.grantSubscription(payload),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: subscriptionKeys.providerSubscriptions() });
    },
  });
}

// ── Provider self-service (workshop / scrap "الاشتراك") ─────────────────────

export const myProviderSubscriptionKeys = {
  all: [...subscriptionKeys.all, "me"] as const,
  active: () => [...myProviderSubscriptionKeys.all, "active"] as const,
  history: (userId: number) => [...myProviderSubscriptionKeys.all, "history", userId] as const,
  plan: (planId: number) => [...myProviderSubscriptionKeys.all, "plan", planId] as const,
};

/** Signed-in provider's active subscription; `null` = none. */
export function useMyActiveSubscription() {
  return useQuery({
    queryKey: myProviderSubscriptionKeys.active(),
    queryFn: () => subscriptionsApi.getMyActiveSubscription(),
  });
}

/**
 * Signed-in provider's subscription history. Optional on the page: whether
 * provider tokens may read `/ProviderSubscriptions/user/{id}` is not
 * live-verified, so a failure only hides the history section (no retries).
 */
export function useMySubscriptionHistory(userId: number | null) {
  return useQuery({
    queryKey: myProviderSubscriptionKeys.history(userId ?? 0),
    queryFn: () => subscriptionsApi.listUserSubscriptions(userId ?? 0),
    enabled: userId !== null && userId > 0,
    retry: false,
  });
}

/** Price / duration of the subscribed plan. Optional, same reason as history. */
export function useSubscriptionPlanDetails(planId: number | null) {
  return useQuery({
    queryKey: myProviderSubscriptionKeys.plan(planId ?? 0),
    queryFn: () => subscriptionsApi.getPlanDetails(planId ?? 0),
    enabled: planId !== null && planId > 0,
    retry: false,
    staleTime: 5 * 60_000,
  });
}
