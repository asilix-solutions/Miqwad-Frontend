/**
 * Cancellation fee rules (backend docs `cancellation-fee-rules`, live Swagger 2026-12-22).
 *
 * One percentage per order status decides how much Miqwad keeps when an admin
 * cancels a PAID tow order without typing a fee. Admin only.
 *
 * - `GET /cancellation-fee-rules` → every rule (not paged).
 * - `PUT /cancellation-fee-rules/{orderStatus}` `{ percentage 0..100, isActive }`
 *   creates or updates the rule. Setting a value is idempotent.
 * - Only InWaiting (1), Ready (2) and Shipped (3) can have a rule.
 * - Fee = order total × percentage / 100, rounded to 2 decimals.
 *
 * `orderStatus` is a number in Swagger; a name ("Shipped") is accepted too, so
 * the adapter reads both.
 */
import { apiClient } from "@shared/lib/axios";
import { confirmMutation } from "@shared/lib/confirmedMutation";
import { AppError } from "@shared/types/api";
import { ORDER_STATUS_MAP } from "@modules/orders/lib/orderEnums";

/** Order statuses that can carry a rule, in workflow order. */
export const FEE_RULE_STATUSES = [
  ORDER_STATUS_MAP.InWaiting.number,
  ORDER_STATUS_MAP.Ready.number,
  ORDER_STATUS_MAP.Shipped.number,
] as const;

export type FeeRuleStatus = (typeof FEE_RULE_STATUSES)[number];

export interface CancellationFeeRule {
  orderStatus: FeeRuleStatus;
  percentage: number;
  isActive: boolean;
  updatedAt: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object";

export function isFeeRuleStatus(value: number | null | undefined): value is FeeRuleStatus {
  return FEE_RULE_STATUSES.some((status) => status === value);
}

function ruleStatus(raw: unknown): FeeRuleStatus | null {
  if (typeof raw === "number") return isFeeRuleStatus(raw) ? raw : null;
  if (typeof raw === "string") {
    const text = raw.trim();
    const numeric = /^\d+$/.test(text) ? Number(text) : null;
    if (numeric !== null) return isFeeRuleStatus(numeric) ? numeric : null;
    const entry = Object.entries(ORDER_STATUS_MAP).find(
      ([name]) => name.toLowerCase() === text.toLowerCase(),
    );
    const code = entry?.[1].number;
    return isFeeRuleStatus(code) ? code : null;
  }
  return null;
}

/** Drops anything the UI cannot use safely instead of failing the whole list. */
export function adaptFeeRule(raw: unknown): CancellationFeeRule | null {
  if (!isRecord(raw)) return null;
  const orderStatus = ruleStatus(raw.orderStatus);
  const percentage = raw.percentage;
  if (
    orderStatus === null ||
    typeof percentage !== "number" ||
    !Number.isFinite(percentage) ||
    percentage < 0 ||
    percentage > 100
  ) {
    return null;
  }
  return {
    orderStatus,
    percentage,
    isActive: raw.isActive !== false,
    updatedAt:
      typeof raw.updatedAt === "string"
        ? raw.updatedAt
        : typeof raw.createdAt === "string"
          ? raw.createdAt
          : null,
  };
}

function envelopeData(raw: unknown): unknown {
  if (!isRecord(raw) || typeof raw.success !== "boolean") {
    throw new AppError("Invalid fee rules response", "TOW_FEE_RULES_CONTRACT");
  }
  if (!raw.success) {
    throw new AppError(typeof raw.message === "string" ? raw.message : "", "OP_REJECTED");
  }
  return raw.data;
}

/** The fee the backend would apply: total × percentage, rounded to 2 decimals. */
export function ruleFee(total: number | null, percentage: number): number | null {
  if (total === null || !Number.isFinite(total)) return null;
  return Math.round(total * percentage) / 100;
}

/** Percentage text 0..100 with up to 2 decimals, or `null`. */
export function parseFeePercentage(input: string): number | null {
  const text = input.trim();
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  return value >= 0 && value <= 100 ? value : null;
}

export const cancellationFeeRulesApi = {
  async list(signal?: AbortSignal): Promise<CancellationFeeRule[]> {
    const { data } = await apiClient.get<unknown>("/cancellation-fee-rules", { signal });
    const rules = envelopeData(data);
    if (rules === null || rules === undefined) return [];
    if (!Array.isArray(rules)) {
      throw new AppError("Invalid fee rules response", "TOW_FEE_RULES_CONTRACT");
    }
    return rules.map(adaptFeeRule).filter((rule): rule is CancellationFeeRule => rule !== null);
  },

  async set(
    orderStatus: FeeRuleStatus,
    body: { percentage: number; isActive: boolean },
  ): Promise<void> {
    const response = await apiClient.put<unknown>(`/cancellation-fee-rules/${orderStatus}`, body);
    confirmMutation(response);
  },
};
