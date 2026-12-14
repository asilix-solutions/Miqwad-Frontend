import { AppError } from "@shared/types/api";
import type { AdminUserRow } from "@modules/admin/types";

// No stable busy-driver code is documented. Match only the exact, user-verified
// HTTP 409 message (allow surrounding whitespace, not fuzzy/substring matches).
const busyDriverMessage = "سائق السطحة مشغول بطلب آخر حاليًا";

/**
 * Backend error keys for PUT /Orders/{id}/tow-truck-driver (backend list,
 * 2026-12-14). Each key gets its own short message; unknown keys fall back to
 * the status mapping below. The backend message text is still never rendered.
 */
const ASSIGNMENT_KEY_MESSAGES: Record<string, string> = {
  "Order.TowTruckDriverRequired": "errDriverRequired",
  "Order.TowTruckCostRange": "errCostRange",
  "Order.TowTruckDurationMaxLength": "errDurationTooLong",
  "Order.NotFound": "errOrderNotFound",
  "Order.TypeNotTowTruck": "orderWrongType",
  "Order.TowTruckDriverNotFound": "errDriverNotFound",
  "Order.TowTruckDriverInactive": "driverInactive",
  "Order.UserIdNotTowTruckDriver": "driverWrongRole",
  "TowTruckDriver.Unavailable": "errDriverOffline",
  "TowTruckDriver.BusyWithWaitingOrder": "errDriverBusyWaiting",
  "TowTruckDriver.BusyWithReadyOrder": "errDriverBusyReady",
  "TowTruckDriver.BusyWithOrderInProgress": "errDriverBusyTrip",
  "Order.TowTruckCostRequired": "errCostRequired",
  "Order.TowTruckDurationRequired": "errDurationRequired",
  "TowTruckDriver.Busy": "errDriverJustTaken",
};

/** Backend error keys for DELETE /Orders/{id}/tow-truck-driver. */
export const REMOVAL_KEY_MESSAGES: Record<string, string> = {
  "Order.NotFound": "errOrderNotFound",
  "Order.TypeNotTowTruck": "orderWrongType",
  "Order.TowTruckDriverRemovalOrderClosed": "errRemovalClosed",
  "Order.NoTowTruckDriverAssigned": "errNoDriverToRemove",
};

/** Rejections about the chosen driver; they stop applying once another driver is picked. */
export const DRIVER_REJECTIONS: ReadonlySet<string> = new Set([
  "assignmentDriverBusy",
  "errDriverNotFound",
  "driverInactive",
  "driverWrongRole",
  "errDriverOffline",
  "errDriverBusyWaiting",
  "errDriverBusyReady",
  "errDriverBusyTrip",
  "errDriverJustTaken",
]);

/** First backend key that has a message in `table`, or null. */
export function keyedMessage(error: AppError, table: Record<string, string>): string | null {
  for (const key of error.keys ?? []) {
    if (Object.hasOwn(table, key)) return table[key];
  }
  return null;
}

export function assignmentRejection(error: unknown): string | null {
  if (!(error instanceof AppError)) return null;
  if (error.code === "ASSIGNMENT_REJECTED" && error.status === undefined)
    return "assignmentRejected";
  if (error.status && error.status >= 400 && error.status < 500) {
    const keyed = keyedMessage(error, ASSIGNMENT_KEY_MESSAGES);
    if (keyed) return keyed;
  }
  switch (error.status) {
    case 400:
      return "assignmentInvalidRequest";
    case 401:
      return "assignmentAuthentication";
    case 403:
      return "assignmentForbidden";
    case 404:
      return "assignmentMissing";
    case 409:
      return typeof error.message === "string" && error.message.trim() === busyDriverMessage
        ? "assignmentDriverBusy"
        : "assignmentConflict";
    case 422:
      return "assignmentValidation";
    default:
      return null;
  }
}

// Only controlled translation keys cross into presentation. Backend message,
// fields and errors are never rendered, even if they contain plausible text.
export function uncertainAssignmentReason(error: unknown): string {
  if (error instanceof AppError) {
    if (["ECONNABORTED", "ETIMEDOUT"].includes(error.code)) return "submissionTimeout";
    if (error.status && error.status >= 500) return "submissionServerError";
    if (error.code === "ASSIGNMENT_UNCERTAIN") return "submissionMalformed";
    if (["ERR_NETWORK", "NETWORK_ERROR"].includes(error.code)) return "submissionNetwork";
  }
  return "submissionUnknown";
}

export function driverEligibilityMessage(driver: AdminUserRow, expectedId: string): string | null {
  if (driver.id !== expectedId) return "driverChanged";
  if (driver.role !== 5) return "driverWrongRole";
  if (driver.isActive === false) return "driverInactive";
  if (driver.isActive !== true) return "driverChanged";
  return null;
}

export function readFailureMessage(error: unknown): string {
  if (error instanceof AppError) {
    if (error.status === 401) return "readAuthentication";
    if (error.status === 403) return "readForbidden";
    if (error.status === 404) return "readMissing";
    if (error.code === "TOW_ORDER_TYPE") return "orderWrongType";
    if (error.code === "TOW_ORDER_ID") return "orderIdentityInvalid";
  }
  return "errorHint";
}
