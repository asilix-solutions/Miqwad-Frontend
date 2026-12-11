/**
 * The backend localises `message` and `errors[]` via Accept-Language, so they
 * are shown as they are (guide §2.2, §5). Anything else maps to a generic key.
 */
import { AppError } from "@shared/types/api";
import { FINANCE_CONTRACT_ERROR, FINANCE_REJECTED_ERROR } from "../api/dealerFinanceApi";
import { FINANCE_TOO_MANY_ROWS } from "../api/financeMultiFilter";

/**
 * When the response carries no backend envelope, the shared axios layer falls
 * back to axios's own English text ("Request failed with status code 404",
 * "Network Error", "timeout of …"). That is transport noise, not a translated
 * server message, so it must never reach the user.
 */
const TRANSPORT_MESSAGE =
  /^(Request failed with status code \d+|Network Error|timeout of \d+ms exceeded)$/;

function serverMessage(error: AppError): string | undefined {
  const text = error.message.trim();
  return text && !TRANSPORT_MESSAGE.test(text) ? text : undefined;
}

/** Server-provided, already-translated messages safe to show (400/404/business rules). */
export function financeServerMessages(error: unknown): string[] {
  if (!(error instanceof AppError)) return [];
  if (error.code === FINANCE_CONTRACT_ERROR || error.code === FINANCE_TOO_MANY_ROWS) return [];
  if (error.status !== undefined && error.status >= 500) return [];
  if (error.status === 401 || error.status === 403) return [];
  const messages = [serverMessage(error), ...(error.errors ?? [])];
  return [...new Set(messages.filter((text): text is string => Boolean(text?.trim())))];
}

/** i18n key for the generic part of an error (under `dealerFinance.errors`). */
export function financeErrorKey(error: unknown): string {
  if (error instanceof AppError) {
    if (error.code === FINANCE_CONTRACT_ERROR) return "dealerFinance.errors.contract";
    if (error.code === FINANCE_TOO_MANY_ROWS) return "dealerFinance.errors.tooManyRows";
    if (error.status === 403) return "dealerFinance.errors.forbidden";
    // A 404 with no backend message means the route itself is missing on the
    // server (e.g. the finance API is not deployed there), not a missing record.
    if (error.status === 404) {
      return serverMessage(error) || error.errors?.length
        ? "dealerFinance.errors.notFound"
        : "dealerFinance.errors.serviceUnavailable";
    }
    if (error.status === 400) return "dealerFinance.errors.invalid";
    if (error.status === 409) return "dealerFinance.errors.conflict";
  }
  return "dealerFinance.errors.generic";
}

/**
 * A 404 that the backend answered with its envelope (a message or errors):
 * the record does not exist. A bare 404 means the route is missing on the
 * server and is not a "no record" answer.
 */
export function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof AppError &&
    error.status === 404 &&
    Boolean(serverMessage(error) || error.errors?.length)
  );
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
