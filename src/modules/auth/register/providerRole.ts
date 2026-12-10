/**
 * @file Maps the provider types that register through POST
 * /api/auth/register to the backend `UserRole` number sent as `role`.
 * Since Dec 2026 that endpoint rejects Dealer (2) and no longer defaults
 * `role`, so dealers are deliberately absent here — they register through
 * POST /api/auth/register/dealer (see `register/dealer/`).
 * Backend enum: Dealer=2, WorkshopOwner=3, SalvageSpecialist=4,
 * TowTruckDriver=5, Driver=7 (5/7 sign up from the mobile apps).
 */

import type { GenericRegisterProviderType } from "../types";

export const GENERIC_REGISTER_ROLE: Record<GenericRegisterProviderType, 3 | 4> = {
  workshop: 3,
  scrap: 4,
};
