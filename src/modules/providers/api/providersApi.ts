import { apiClient } from "@shared/lib/axios";
import type {
  ProviderDocument,
  ProviderProfile,
  RegisterProviderRequest,
} from "../types";

/**
 * Transport layer for the Providers endpoints (Sprint 3).
 *
 * Maps to the .NET Swagger contract:
 *   POST   /ServiceProviders/register
 *   GET    /ServiceProviders/{id}/profile
 *   POST   /ServiceProviders/{id}/documents       (BE-side TBD, mocked)
 *   GET    /providers/{providerId}/services
 *   POST   /providers/{providerId}/services
 *   PUT    /providers/{providerId}/services/{id}  (BE-side TBD, mocked)
 *   DELETE /providers/{providerId}/services/{id}  (BE-side TBD, mocked)
 */
export const providersApi = {
  // ---- Registration / profile ---------------------------------------------
  register: async (payload: RegisterProviderRequest): Promise<ProviderProfile> => {
    const { data } = await apiClient.post<ProviderProfile>(
      "/ServiceProviders/register",
      payload,
    );
    return data;
  },

  profile: async (providerId: number): Promise<ProviderProfile> => {
    const { data } = await apiClient.get<ProviderProfile>(
      `/ServiceProviders/${providerId}/profile`,
    );
    return data;
  },

  myProfile: async (): Promise<ProviderProfile> => {
    const { data } = await apiClient.get<ProviderProfile>("/provider/me");
    return data;
  },

  uploadDocuments: async (
    providerId: number,
    documents: ProviderDocument[],
  ): Promise<ProviderProfile> => {
    const { data } = await apiClient.post<ProviderProfile>(
      `/ServiceProviders/${providerId}/documents`,
      { documents },
    );
    return data;
  },
};
