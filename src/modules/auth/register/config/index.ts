/**
 * @file Layer 3 (part 1) — provider-type → config registry for the generic
 * signup form (POST /api/auth/register). Dealers are not here: they use the
 * dedicated wizard in `../dealer/` (POST /api/auth/register/dealer).
 */

import type { GenericRegisterProviderType } from "../../types";
import type { ProviderRegisterConfig } from "./types";
import { workshopRegisterConfig } from "./workshop.config";
import { scrapRegisterConfig } from "./scrap.config";

export const providerRegisterConfigs: Record<GenericRegisterProviderType, ProviderRegisterConfig> =
  {
    workshop: workshopRegisterConfig,
    scrap: scrapRegisterConfig,
  };

export type { ProviderRegisterConfig, ProviderRegisterFormValues } from "./types";
