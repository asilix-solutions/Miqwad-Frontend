/** Validates the `GET /Dashboard/admin` envelope; a missing figure is an error, never a zero. */
import { z } from "zod";
import { parse } from "@modules/dealer-finance/api/dealerFinanceApi";
import type { DashboardStats } from "../types";

const count = z.number().int().nonnegative();

const dashboardStatsSchema = z.object({
  totalUsers: count,
  activeUsers: count,
  inactiveUsers: count,
  totalCustomers: count,
  inactiveCustomers: count,
  totalProviders: count,
  inactiveProviders: count,
});

export function adaptDashboardStats(raw: unknown): DashboardStats {
  return parse(dashboardStatsSchema, raw);
}
