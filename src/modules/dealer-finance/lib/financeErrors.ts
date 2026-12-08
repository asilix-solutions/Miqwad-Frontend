/**
 * The backend localises `message` and `errors[]` via Accept-Language, so they
 * are shown as they are (guide §2.2, §5). Anything else maps to a generic key.
 */
import { AppError } from "@shared/types/api";
import { FINANCE_CONTRACT_ERROR, FINANCE_REJECTED_ERROR } from "../api/dealerFinanceApi";

/** Server-provided, already-translated messages safe to show (400/404/business rules). */
export function financeServerMessages(error: unknown): string[] {
  if (!(error instanceof AppError)) return [];
  if (error.code === FINANCE_CONTRACT_ERROR) return [];
  if (error.status !== undefined && error.status >= 500) return [];
  if (error.status === 401 || error.status === 403) return [];
  return [...new Set([error.message, ...(error.errors ?? [])].filter((text) => text.trim()))];
}

/** i18n key for the generic part of an error (under `dealerFinance.errors`). */
export function financeErrorKey(error: unknown): string {
  if (error instanceof AppError) {
    if (error.code === FINANCE_CONTRACT_ERROR) return "dealerFinance.errors.contract";
    if (error.status === 403) return "dealerFinance.errors.forbidden";
    if (error.status === 404) return "dealerFinance.errors.notFound";
    if (error.status === 400) return "dealerFinance.errors.invalid";
  }
  return "dealerFinance.errors.generic";
}

export function isFinanceNotFound(error: unknown): boolean {
  return error instanceof AppError && error.status === 404;
}

/**
 * A write whose outcome we could not observe: network/timeout (no status),
 * 5xx, or a 2xx we could not parse (contract error). The server may have
 * applied it, so the UI must not invite an immediate resubmit.
 * A `success:false` envelope or any 4xx is a definite rejection.
 */
export function isUncertainWriteOutcome(error: unknown): boolean {
  if (!(error instanceof AppError)) return true;
  if (error.code === FINANCE_REJECTED_ERROR) return false;
  return error.status === undefined || error.status >= 500;
}
