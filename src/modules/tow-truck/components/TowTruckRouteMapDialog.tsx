/**
 * @file TowTruckRouteMapDialog.tsx
 * @description «عرض العناوين على الخريطة»: pickup, destination and the driving route.
 * Google Maps (existing VITE_GOOGLE_MAPS_API_KEY loader) draws the real road route
 * with distance/time. The script loads on the first opening only, and one map per route
 * is reused across openings (see lib/routeMapSession.ts). If the key is missing or the Directions request fails, a
 * Leaflet/OpenStreetMap fallback shows both points joined by a dashed line, and the
 * «فتح في خرائط Google» link always works without a key.
 */
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, Flag, MapPin } from "lucide-react";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGooglePlacesApi } from "@modules/admin/hooks/useGooglePlacesApi";
import type { GoogleMapsWindow } from "@modules/admin/types/googlePlaces";
import type { TowTruckOrder } from "../lib/towTruckModel";
import {
  googleDirectionsUrl,
  mappablePoint,
  straightLineKm,
  type MapPoint,
} from "../lib/orderJourney";
import {
  createRouteMapSession,
  routeKey,
  type MapsCore,
  type RouteMapSession,
  type RouteSummary,
} from "../lib/routeMapSession";

const ORIGIN_COLOR = "#043168";
const DESTINATION_COLOR = "#F45E2B";

interface Props {
  order: TowTruckOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const pinIcon = (color: string) =>
  L.divIcon({
    className: "tow-route-pin",
    html: `<svg width="30" height="40" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg" style="transform:translate(-50%,-100%)"><path d="M16 0C7.163 0 0 7.163 0 16C0 27.5 16 42 16 42C16 42 32 27.5 32 16C32 7.163 24.837 0 16 0Z" fill="${color}"/><circle cx="16" cy="16" r="6" fill="#fff"/></svg>`,
    iconSize: [30, 40],
    iconAnchor: [0, 0],
  });

function LeafletFit({ origin, destination }: { origin: MapPoint; destination: MapPoint }) {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(
      [
        [origin.lat, origin.lng],
        [destination.lat, destination.lng],
      ],
      { padding: [48, 48] },
    );
  }, [map, origin, destination]);
  return null;
}

interface RouteOutcome {
  key: string;
  summary: RouteSummary | null;
}

function GoogleRouteMap({
  origin,
  destination,
  sessionRef,
  onOutcome,
}: {
  origin: MapPoint;
  destination: MapPoint;
  sessionRef: RefObject<RouteMapSession | null>;
  onOutcome: (outcome: RouteOutcome) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const maps = (window as unknown as GoogleMapsWindow).google?.maps as unknown as
      | MapsCore
      | undefined;
    if (!container.current || !maps?.Map) return;
    const key = routeKey(origin, destination);
    if (sessionRef.current?.key !== key) {
      sessionRef.current?.dispose();
      sessionRef.current = createRouteMapSession({
        maps,
        origin,
        destination,
        routeColor: ORIGIN_COLOR,
        onRoute: (summary) => onOutcome({ key, summary }),
        onRouteFailed: () => onOutcome({ key, summary: null }),
      });
    }
    const session = sessionRef.current;
    session.attach(container.current);
    return () => session.detach();
  }, [origin, destination, sessionRef, onOutcome]);
  return <div ref={container} className="h-full w-full" />;
}

export function TowTruckRouteMapDialog({ order, open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const [outcome, setOutcome] = useState<RouteOutcome | null>(null);
  const [hasOpened, setHasOpened] = useState(open);
  if (open && !hasOpened) setHasOpened(true);
  const sessionRef = useRef<RouteMapSession | null>(null);

  const origin = useMemo(() => mappablePoint(order.origin), [order.origin]);
  const destination = useMemo(() => mappablePoint(order.destination), [order.destination]);
  const both = origin && destination && !order.sameLocations ? { origin, destination } : null;
  const google = useGooglePlacesApi({ enabled: hasOpened && both !== null });
  const useGoogle = google.isReady && both;
  const useFallback = both && !google.isReady && !google.isLoading;

  const current =
    outcome && both && outcome.key === routeKey(both.origin, both.destination) ? outcome : null;
  const route = current?.summary ?? null;
  const routeFailed = current !== null && current.summary === null;

  useEffect(
    () => () => {
      sessionRef.current?.dispose();
      sessionRef.current = null;
    },
    [],
  );

  const addressLine = (point: TowTruckOrder["origin"]) =>
    [point.title, point.description].filter(Boolean).join(" · ") || t("towTruck.wsAddressMissing");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        size="lg"
        dir={i18n.dir()}
        className="gap-4 rounded-2xl border-0 bg-white sm:max-w-3xl"
      >
        <DialogHeader className="text-start sm:text-start">
          <DialogTitle className="text-brand-blue text-lg font-bold">
            {t("towTruck.wsMapTitle")}
          </DialogTitle>
          <DialogDescription className="text-ink-500 text-xs">
            {t(`towTruck.${order.isInterCity ? "wsMapHintIntercity" : "wsMapHint"}`)}
          </DialogDescription>
        </DialogHeader>

        <ol className="grid gap-2 sm:grid-cols-2">
          <li className="border-ink-200 flex items-start gap-2.5 rounded-xl border p-3">
            <MapPin size={18} className="text-brand-blue mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="text-ink-500 block text-[11px]">
                {t("towTruck.wsPickup")} <span aria-hidden="true">(A)</span>
              </span>
              <p className="text-ink-900 text-sm font-semibold break-words">
                {addressLine(order.origin)}
              </p>
            </div>
          </li>
          <li className="border-ink-200 flex items-start gap-2.5 rounded-xl border p-3">
            <Flag size={18} className="text-brand-orange mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <span className="text-ink-500 block text-[11px]">
                {t("towTruck.wsDropoff")} <span aria-hidden="true">(B)</span>
              </span>
              <p className="text-ink-900 text-sm font-semibold break-words">
                {addressLine(order.destination)}
              </p>
            </div>
          </li>
        </ol>

        <div className="border-ink-200 bg-ink-50 relative h-[min(60vh,420px)] overflow-hidden rounded-xl border">
          {!both ? (
            <div className="text-ink-500 flex h-full items-center justify-center p-6 text-center text-sm">
              {t("towTruck.wsMapNoCoordinates")}
            </div>
          ) : useGoogle ? (
            <GoogleRouteMap
              origin={both.origin}
              destination={both.destination}
              sessionRef={sessionRef}
              onOutcome={setOutcome}
            />
          ) : useFallback ? (
            <MapContainer
              center={[both.origin.lat, both.origin.lng]}
              zoom={11}
              className="h-full w-full"
              scrollWheelZoom
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <Marker position={[both.origin.lat, both.origin.lng]} icon={pinIcon(ORIGIN_COLOR)} />
              <Marker
                position={[both.destination.lat, both.destination.lng]}
                icon={pinIcon(DESTINATION_COLOR)}
              />
              <Polyline
                positions={[
                  [both.origin.lat, both.origin.lng],
                  [both.destination.lat, both.destination.lng],
                ]}
                pathOptions={{ color: ORIGIN_COLOR, weight: 3, dashArray: "8 8" }}
              />
              <LeafletFit origin={both.origin} destination={both.destination} />
            </MapContainer>
          ) : (
            <div
              className="text-ink-500 flex h-full items-center justify-center text-sm"
              role="status"
            >
              {t("towTruck.wsMapLoading")}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-ink-700 text-xs" role="status">
            {route
              ? t("towTruck.wsMapRoute", { distance: route.distance, duration: route.duration })
              : both
                ? t(
                    routeFailed || useFallback ? "towTruck.wsMapStraight" : "towTruck.wsMapApprox",
                    {
                      km: straightLineKm(both.origin, both.destination).toFixed(1),
                    },
                  )
                : null}
          </p>
          {both && (
            <a
              href={googleDirectionsUrl(both.origin, both.destination)}
              target="_blank"
              rel="noopener noreferrer"
              className="border-ink-200 text-ink-900 hover:bg-ink-100 inline-flex h-9 items-center gap-2 rounded-[var(--radius-md)] border bg-white px-3 text-xs font-semibold"
            >
              <ExternalLink size={14} aria-hidden="true" />
              {t("towTruck.wsOpenInGoogleMaps")}
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
