/**
 * @file TowTruckRouteMapDialog.tsx
 * @description «عرض العناوين على الخريطة»: pickup, destination and the driving route.
 * Google Maps (existing VITE_GOOGLE_MAPS_API_KEY loader) draws the real road route
 * with distance/time; if the key is missing or the Directions request fails, a
 * Leaflet/OpenStreetMap fallback shows both points joined by a dashed line, and the
 * «فتح في خرائط Google» link always works without a key.
 */
import { useEffect, useMemo, useRef, useState } from "react";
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

const ORIGIN_COLOR = "#043168";
const DESTINATION_COLOR = "#F45E2B";

interface Props {
  order: TowTruckOrder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface RouteSummary {
  distance: string;
  duration: string;
}

// Minimal structural types for the parts of google.maps used here.
interface DirectionsLeg {
  distance?: { text: string };
  duration?: { text: string };
}
interface DirectionsResult {
  routes: { legs: DirectionsLeg[] }[];
}
interface RoutesNamespace {
  DirectionsService: new () => {
    route: (request: Record<string, unknown>) => Promise<DirectionsResult>;
  };
  DirectionsRenderer: new (options: Record<string, unknown>) => {
    setDirections: (result: DirectionsResult) => void;
    setMap: (map: unknown) => void;
  };
}
interface MapsCore {
  Map: new (
    element: HTMLElement,
    options: Record<string, unknown>,
  ) => {
    fitBounds: (
      bounds: { north: number; south: number; east: number; west: number },
      padding?: number,
    ) => void;
  };
  Marker: new (options: Record<string, unknown>) => { setMap: (map: unknown) => void };
  Polyline: new (options: Record<string, unknown>) => { setMap: (map: unknown) => void };
  importLibrary?: (name: string) => Promise<unknown>;
}

function boundsOf(a: MapPoint, b: MapPoint) {
  return {
    north: Math.max(a.lat, b.lat),
    south: Math.min(a.lat, b.lat),
    east: Math.max(a.lng, b.lng),
    west: Math.min(a.lng, b.lng),
  };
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

function GoogleRouteMap({
  origin,
  destination,
  onRoute,
  onRouteFailed,
}: {
  origin: MapPoint;
  destination: MapPoint;
  onRoute: (summary: RouteSummary) => void;
  onRouteFailed: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const maps = (window as unknown as GoogleMapsWindow).google?.maps as unknown as
      | MapsCore
      | undefined;
    if (!container.current || !maps?.Map) return;
    let cancelled = false;
    const map = new maps.Map(container.current, {
      center: origin,
      zoom: 11,
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: true,
      clickableIcons: false,
    });
    map.fitBounds(boundsOf(origin, destination), 56);
    const overlays: { setMap: (map: unknown) => void }[] = [
      new maps.Marker({ position: origin, map, label: { text: "A", color: "#fff" } }),
      new maps.Marker({ position: destination, map, label: { text: "B", color: "#fff" } }),
    ];
    const drawStraightLine = () => {
      overlays.push(
        new maps.Polyline({
          path: [origin, destination],
          map,
          strokeOpacity: 0,
          icons: [
            {
              icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: ORIGIN_COLOR, scale: 3 },
              offset: "0",
              repeat: "14px",
            },
          ],
        }),
      );
    };
    const loadRoutes = maps.importLibrary
      ? maps.importLibrary("routes")
      : Promise.reject(new Error("routes library unavailable"));
    loadRoutes
      .then(async (library) => {
        const routes = library as RoutesNamespace;
        const result = await new routes.DirectionsService().route({
          origin,
          destination,
          travelMode: "DRIVING",
        });
        if (cancelled) return;
        const renderer = new routes.DirectionsRenderer({
          map,
          suppressMarkers: true,
          preserveViewport: false,
          polylineOptions: { strokeColor: ORIGIN_COLOR, strokeWeight: 5, strokeOpacity: 0.85 },
        });
        renderer.setDirections(result);
        overlays.push(renderer);
        const leg = result.routes[0]?.legs[0];
        if (leg?.distance?.text && leg.duration?.text)
          onRoute({ distance: leg.distance.text, duration: leg.duration.text });
      })
      .catch(() => {
        if (cancelled) return;
        drawStraightLine();
        onRouteFailed();
      });
    return () => {
      cancelled = true;
      overlays.forEach((overlay) => overlay.setMap(null));
    };
  }, [origin, destination, onRoute, onRouteFailed]);
  return <div ref={container} className="h-full w-full" />;
}

export function TowTruckRouteMapDialog({ order, open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const google = useGooglePlacesApi();
  const [route, setRoute] = useState<RouteSummary | null>(null);
  const [routeFailed, setRouteFailed] = useState(false);

  const origin = useMemo(() => mappablePoint(order.origin), [order.origin]);
  const destination = useMemo(() => mappablePoint(order.destination), [order.destination]);
  const both = origin && destination && !order.sameLocations ? { origin, destination } : null;
  const useGoogle = google.isReady && both;
  const useFallback = both && !google.isReady && !google.isLoading;

  const handleRoute = useMemo(() => (summary: RouteSummary) => setRoute(summary), []);
  const handleRouteFailed = useMemo(() => () => setRouteFailed(true), []);

  const addressLine = (point: TowTruckOrder["origin"]) =>
    [point.title, point.description].filter(Boolean).join(" · ") || t("towTruck.wsAddressMissing");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setRoute(null);
          setRouteFailed(false);
        }
        onOpenChange(next);
      }}
    >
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
              onRoute={handleRoute}
              onRouteFailed={handleRouteFailed}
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
