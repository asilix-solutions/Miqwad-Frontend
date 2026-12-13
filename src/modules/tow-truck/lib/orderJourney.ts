/**
 * Presentation model for the order workspace ("from offer to completed transport").
 * Pure, read-only projections of the adapted Orders GET. Eligibility for any
 * mutation stays in `dispatchModel.ts` / the operation hooks; nothing here
 * grants or blocks an action.
 */
import type { TowTruckOrder } from "./towTruckModel";

export type JourneyStage =
  | "prepare"
  | "awaitingPayment"
  | "paymentFailed"
  | "paymentUnverified"
  | "paid"
  | "refunded"
  | "inTransit"
  | "completed"
  | "cancelled"
  | "unknown";

/** Steps shown in «خطوات الطلب»: 1 offer, 2 payment, 3 transport, 4 completion. */
export type JourneyStep = 1 | 2 | 3 | 4;

export function journeyStage(order: TowTruckOrder): JourneyStage {
  // Order status first: terminal and in-transit states win over payment.
  if (order.statusCode === 5 || order.status === "Canceled") return "cancelled";
  if (order.statusCode === 4 || order.status === "Received") return "completed";
  if (order.statusCode === 3 || order.status === "Shipped") return "inTransit";
  if (order.assignment === "unknown") return "unknown";
  if (order.assignment === "unassigned") return "prepare";
  // Assigned (offer sent). Payment never inferred from an amount.
  if (!order.paymentStatusValid) return "paymentUnverified";
  switch (order.paymentCode) {
    case null:
    case 0:
    case 1:
      return "awaitingPayment";
    case 2:
      return "paid";
    case 3:
      return "paymentFailed";
    case 4:
      return "refunded";
    default:
      return "paymentUnverified";
  }
}

export function journeyStep(stage: JourneyStage): JourneyStep {
  switch (stage) {
    case "prepare":
    case "unknown":
      return 1;
    case "awaitingPayment":
    case "paymentFailed":
    case "paymentUnverified":
    case "refunded":
      return 2;
    case "paid":
    case "inTransit":
      return 3;
    case "completed":
    case "cancelled":
      return 4;
  }
}

/** Tone of the status pill and of the action card. */
export function journeyTone(
  stage: JourneyStage,
): "action" | "info" | "success" | "danger" | "muted" {
  switch (stage) {
    case "prepare":
      return "action";
    case "paid":
    case "inTransit":
    case "completed":
      return "success";
    case "paymentFailed":
    case "cancelled":
      return "danger";
    case "unknown":
    case "refunded":
      return "muted";
    default:
      return "info";
  }
}

/** Driver removal is offered while a driver is assigned and the order is not terminal. */
export function canOfferRemoval(order: TowTruckOrder): boolean {
  const stage = journeyStage(order);
  return order.assignment === "assigned" && stage !== "completed" && stage !== "cancelled";
}

// ── Expected transport duration ────────────────────────────────────────────
// The backend stores `duration` as free text (≤ 100 chars) shown to the
// customer. The editor composes a readable Arabic range and parses it back.

export const DURATION_UNITS = ["minute", "hour", "day", "week", "month"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];
export interface DurationRange {
  from: number;
  fromUnit: DurationUnit;
  to: number;
  toUnit: DurationUnit;
}

const UNIT_AR: Record<DurationUnit, string> = {
  minute: "دقيقة",
  hour: "ساعة",
  day: "يوم",
  week: "أسبوع",
  month: "شهر",
};
const UNIT_MINUTES: Record<DurationUnit, number> = {
  minute: 1,
  hour: 60,
  day: 1440,
  week: 10080,
  month: 43200,
};

export const DEFAULT_DURATION: DurationRange = { from: 1, fromUnit: "hour", to: 2, toUnit: "hour" };
export const DURATION_MAX_VALUE = 999;

export function durationRangeError(
  range: DurationRange,
): "durationNumbers" | "durationOrder" | null {
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= DURATION_MAX_VALUE;
  if (!valid(range.from) || !valid(range.to)) return "durationNumbers";
  if (range.to * UNIT_MINUTES[range.toUnit] < range.from * UNIT_MINUTES[range.fromUnit])
    return "durationOrder";
  return null;
}

/** Text sent to the backend; Arabic because the customer app shows it verbatim. */
export function formatDurationRange(range: DurationRange): string {
  if (range.from === range.to && range.fromUnit === range.toUnit)
    return `${range.from} ${UNIT_AR[range.fromUnit]}`;
  if (range.fromUnit === range.toUnit)
    return `من ${range.from} إلى ${range.to} ${UNIT_AR[range.toUnit]}`;
  return `من ${range.from} ${UNIT_AR[range.fromUnit]} إلى ${range.to} ${UNIT_AR[range.toUnit]}`;
}

const AR_UNIT_PATTERN = "(دقيقة|ساعة|يوم|أسبوع|شهر)";
const unitFromAr = (value: string): DurationUnit =>
  (Object.keys(UNIT_AR) as DurationUnit[]).find((unit) => UNIT_AR[unit] === value) ?? "hour";

/** Parses text produced by `formatDurationRange`; anything else returns null. */
export function parseDurationRange(value: string | null | undefined): DurationRange | null {
  if (!value) return null;
  const text = value.trim().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const single = new RegExp(`^(\\d{1,3}) ${AR_UNIT_PATTERN}$`).exec(text);
  if (single) {
    const n = Number(single[1]);
    const unit = unitFromAr(single[2]);
    return { from: n, fromUnit: unit, to: n, toUnit: unit };
  }
  const sameUnit = new RegExp(`^من (\\d{1,3}) إلى (\\d{1,3}) ${AR_UNIT_PATTERN}$`).exec(text);
  if (sameUnit) {
    const unit = unitFromAr(sameUnit[3]);
    return { from: Number(sameUnit[1]), fromUnit: unit, to: Number(sameUnit[2]), toUnit: unit };
  }
  const mixed = new RegExp(
    `^من (\\d{1,3}) ${AR_UNIT_PATTERN} إلى (\\d{1,3}) ${AR_UNIT_PATTERN}$`,
  ).exec(text);
  if (mixed)
    return {
      from: Number(mixed[1]),
      fromUnit: unitFromAr(mixed[2]),
      to: Number(mixed[3]),
      toUnit: unitFromAr(mixed[4]),
    };
  return null;
}

// ── Locations ──────────────────────────────────────────────────────────────

export interface MapPoint {
  lat: number;
  lng: number;
}

/** Only coordinates that passed the adapter's validity checks are mapped. */
export function mappablePoint(location: TowTruckOrder["origin"]): MapPoint | null {
  if (
    location.quality !== "unverified" ||
    location.latitude === null ||
    location.longitude === null
  )
    return null;
  return { lat: location.latitude, lng: location.longitude };
}

/** Straight-line (great-circle) distance in km; the road distance comes from the map. */
export function straightLineKm(a: MapPoint, b: MapPoint): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Google Maps directions link (no API key needed). */
export function googleDirectionsUrl(origin: MapPoint, destination: MapPoint): string {
  const params = new URLSearchParams({
    api: "1",
    origin: `${origin.lat},${origin.lng}`,
    destination: `${destination.lat},${destination.lng}`,
    travelmode: "driving",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** SAR amounts: Western digits, "," grouping, 2 decimals (project money rule). */
export function formatSar(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
