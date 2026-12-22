/**
 * Cancellation fee rules: a silent read shared by the cancel dialog and the
 * admin editor, and the per-status save. Feedback lives in the components.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@app/store";
import { cancellationFeeRulesApi, type FeeRuleStatus } from "../api/cancellationFeeRulesApi";

export const feeRuleKeys = {
  all: ["tow-truck-cancellation-fee-rules"] as const,
  list: (actor: string) => [...feeRuleKeys.all, actor] as const,
};

/** Rules are admin-only on the backend; other roles never ask for them. */
export function useCanManageFeeRules(): boolean {
  const role = useAppSelector((state) => state.auth.user?.role);
  return role === "admin" || role === "super_admin";
}

export function useCancellationFeeRulesQuery(enabled = true) {
  const actor = useAppSelector((state) => state.auth.user?.id) ?? "";
  const canManage = useCanManageFeeRules();
  return useQuery({
    queryKey: feeRuleKeys.list(actor),
    queryFn: ({ signal }) => cancellationFeeRulesApi.list(signal),
    enabled: enabled && canManage && !!actor,
    staleTime: 60_000,
    retry: false,
  });
}

export function useSetCancellationFeeRuleMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderStatus,
      percentage,
      isActive,
    }: {
      orderStatus: FeeRuleStatus;
      percentage: number;
      isActive: boolean;
    }) => cancellationFeeRulesApi.set(orderStatus, { percentage, isActive }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: feeRuleKeys.all }),
  });
}
