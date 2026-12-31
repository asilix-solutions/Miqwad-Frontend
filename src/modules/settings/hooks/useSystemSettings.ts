import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { systemSettingsApi } from "../api/systemSettingsApi";

const systemSettingsKey = ["admin", "system-settings"] as const;

export function useSystemSettingsQuery() {
  return useQuery({ queryKey: systemSettingsKey, queryFn: systemSettingsApi.get });
}

export function useUpdateSystemSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: systemSettingsApi.update,
    retry: false,
    // Settled, not success: an unconfirmed save may still have reached the server.
    onSettled: () => queryClient.invalidateQueries({ queryKey: systemSettingsKey }),
  });
}
