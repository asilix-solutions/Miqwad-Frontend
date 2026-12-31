/**
 * @file Platform settings transport.
 *   GET /system-settings/admin — everything, documents with raw placeholders
 *   PUT /system-settings       — multipart, replaces every text
 */
import { apiClient } from "@shared/lib/axios";
import { confirmMutation, noMutationReplay } from "@shared/lib/confirmedMutation";
import { AppError } from "@shared/types/api";
import { adaptSystemSettings, buildSettingsForm, hasTexts } from "../lib/systemSettings";
import type { RawSystemSettings, SettingsChanges, SystemSettings } from "../types";

interface Envelope {
  success: boolean;
  message: string | null;
  data: RawSystemSettings | null;
}

/** A logo on a slow connection needs longer than the client's default. */
const SAVE_TIMEOUT_MS = 180_000;

export const systemSettingsApi = {
  get: async (): Promise<SystemSettings> => {
    const { data } = await apiClient.get<Envelope>("/system-settings/admin");
    // Without the current texts a later save would clear them, so never default them.
    if (!data?.success || !data.data) {
      throw new AppError(data?.message || "Settings unavailable", "SETTINGS_UNAVAILABLE");
    }
    return adaptSystemSettings(data.data, import.meta.env.VITE_API_BASE_URL);
  },

  /** Re-reads first, so texts saved elsewhere in the meantime are kept. */
  update: async (changes: SettingsChanges): Promise<void> => {
    const current = await systemSettingsApi.get();
    try {
      const response = await apiClient.put(
        "/system-settings",
        buildSettingsForm(current.texts, changes),
        {
          ...noMutationReplay,
          headers: { "Content-Type": "multipart/form-data" },
          timeout: SAVE_TIMEOUT_MS,
        },
      );
      confirmMutation(response);
    } catch (error) {
      const refused = error instanceof AppError && !!error.status && error.status < 500;
      // A lost reply may hide a finished save. A new logo cannot be checked this way.
      if (refused || changes.logo) throw error;
      const after = await systemSettingsApi.get().catch(() => null);
      if (!after || !hasTexts(after.texts, changes.texts)) throw error;
    }
  },
};
