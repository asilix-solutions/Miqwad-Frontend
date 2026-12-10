/**
 * @file /register/{type} — resolves the provider type from the route via
 * resolveProviderType() (Layer 3). Dealers get the dedicated multi-step
 * wizard (POST /api/auth/register/dealer); workshop and scrap keep the
 * generic signup form (POST /api/auth/register with an explicit role).
 */

import { Navigate, useParams } from "react-router-dom";
import { RegisterProviderShell } from "../register/RegisterProviderShell";
import { DealerRegisterWizard } from "../register/dealer/DealerRegisterWizard";
import { providerRegisterConfigs } from "../register/config";
import { resolveProviderType } from "../register/resolveProviderType";

export function RegisterProviderPage() {
  const { type } = useParams<{ type: string }>();
  const providerType = resolveProviderType(type);

  if (!providerType) {
    return <Navigate to="/register" replace />;
  }

  if (providerType === "dealer") {
    return <DealerRegisterWizard />;
  }

  return <RegisterProviderShell config={providerRegisterConfigs[providerType]} />;
}
