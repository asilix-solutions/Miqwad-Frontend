/**
 * Tow-truck trips (backend System Update 2026-12-02, live Swagger 2026-12-21).
 *
 * - `GET /trips/by-order/{orderId}` → the order's trip; 404 = the order has no
 *   trip (no driver accepted yet) and is returned as `null`.
 * - `PUT /trips/{id}/cancel` `{ cancelNote }` (Admin: any trip that is not
 *   Accepted). Cancels the trip only: the order goes back to Ready, stays paid
 *   and loses its driver, so the admin assigns a new one. Cancelling an already
 *   cancelled trip returns 200 and changes nothing, so re-sending after an
 *   uncertain outcome is safe. Never replayed by the 401 refresh interceptor.
 */
import { apiClient } from "@shared/lib/axios";
import { confirmMutation, noMutationReplay } from "@shared/lib/confirmedMutation";
import { AppError } from "@shared/types/api";

/** TowTruckTripStatus as the backend sends it. */
export const TRIP_STATUS = {
  EnRouteToPickup: 1,
  ArrivedAtPickup: 2,
  Loaded: 3,
  ArrivedAtDestination: 4,
  AwaitingCustomerConfirmation: 5,
  Accepted: 6,
  Disputed: 7,
  Canceled: 8,
} as const;

export type TripStatus = (typeof TRIP_STATUS)[keyof typeof TRIP_STATUS];

export interface TowTruckTrip {
  id: number;
  orderId: number;
  driverId: number | null;
  status: TripStatus;
  cancelNote: string | null;
}

/** Backend limit for `cancelNote` (spaces at both ends are trimmed first). */
export const CANCEL_NOTE_MAX = 500;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object";

const positiveId = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;

function contractError(): AppError {
  return new AppError("Invalid trip response", "TOW_TRIP_CONTRACT");
}

function envelopeData(raw: unknown): unknown {
  if (!isRecord(raw) || typeof raw.success !== "boolean") throw contractError();
  if (!raw.success) {
    const message = typeof raw.message === "string" ? raw.message : "";
    throw new AppError(message, "OP_REJECTED");
  }
  return raw.data;
}

export function adaptTrip(raw: unknown): TowTruckTrip {
  if (!isRecord(raw)) throw contractError();
  const id = positiveId(raw.id);
  const orderId = positiveId(raw.orderId);
  const status = raw.status;
  if (
    id === null ||
    orderId === null ||
    typeof status !== "number" ||
    !Object.values(TRIP_STATUS).includes(status as TripStatus)
  ) {
    throw contractError();
  }
  const note = typeof raw.cancelNote === "string" ? raw.cancelNote.trim() : "";
  return {
    id,
    orderId,
    driverId: positiveId(raw.driverId),
    status: status as TripStatus,
    cancelNote: note || null,
  };
}

/** An admin may cancel any trip that is not finished (Accepted) or already cancelled. */
export function tripCancellable(trip: TowTruckTrip | null | undefined): trip is TowTruckTrip {
  return !!trip && trip.status !== TRIP_STATUS.Accepted && trip.status !== TRIP_STATUS.Canceled;
}

/** Trimmed note, or `null` when it is empty or too long. */
export function parseCancelNote(input: string): string | null {
  const note = input.trim();
  return note && note.length <= CANCEL_NOTE_MAX ? note : null;
}

export const tripsApi = {
  async getByOrder(orderId: string, signal?: AbortSignal): Promise<TowTruckTrip | null> {
    try {
      const { data } = await apiClient.get<unknown>(`/trips/by-order/${orderId}`, { signal });
      const trip = envelopeData(data);
      if (trip === null || trip === undefined) return null;
      const adapted = adaptTrip(trip);
      if (String(adapted.orderId) !== orderId) throw contractError();
      return adapted;
    } catch (error) {
      if (error instanceof AppError && error.status === 404) return null;
      throw error;
    }
  },

  async cancel(tripId: number, cancelNote: string): Promise<void> {
    const response = await apiClient.put<unknown>(
      `/trips/${tripId}/cancel`,
      { cancelNote },
      noMutationReplay,
    );
    confirmMutation(response);
  },
};
