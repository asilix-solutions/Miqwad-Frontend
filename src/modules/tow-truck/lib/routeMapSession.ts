/**
 * @file routeMapSession.ts
 * @description One Google map + driving route per origin/destination pair.
 * Google bills every `new Map` and every Directions request, so the map lives in
 * its own element that the dialog attaches and detaches: closing and reopening
 * the dialog shows the same map again without a new request.
 */
import { googleDirectionsUrl, type MapPoint } from "./orderJourney";

export interface RouteSummary {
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
export interface MapsCore {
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

export interface RouteMapSession {
  key: string;
  attach: (container: HTMLElement) => void;
  detach: () => void;
  dispose: () => void;
}

interface RouteMapOptions {
  maps: MapsCore;
  origin: MapPoint;
  destination: MapPoint;
  routeColor: string;
  onRoute: (summary: RouteSummary) => void;
  onRouteFailed: () => void;
}

export const routeKey = (origin: MapPoint, destination: MapPoint) =>
  googleDirectionsUrl(origin, destination);

const boundsOf = (a: MapPoint, b: MapPoint) => ({
  north: Math.max(a.lat, b.lat),
  south: Math.min(a.lat, b.lat),
  east: Math.max(a.lng, b.lng),
  west: Math.min(a.lng, b.lng),
});

// Google's final answer that no road joins the two points; asking again cannot help.
const hasNoRoute = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  (error.code === "ZERO_RESULTS" || error.code === "NOT_FOUND");

export function createRouteMapSession({
  maps,
  origin,
  destination,
  routeColor,
  onRoute,
  onRouteFailed,
}: RouteMapOptions): RouteMapSession {
  const element = document.createElement("div");
  element.style.width = "100%";
  element.style.height = "100%";

  const overlays: { setMap: (map: unknown) => void }[] = [];
  let map: InstanceType<MapsCore["Map"]> | null = null;
  let straightLine: { setMap: (map: unknown) => void } | null = null;
  let routeState: "idle" | "loading" | "ready" | "failed" | "none" = "idle";
  let disposed = false;

  const createMap = () => {
    const created = new maps.Map(element, {
      center: origin,
      zoom: 11,
      streetViewControl: false,
      mapTypeControl: false,
      fullscreenControl: true,
      clickableIcons: false,
    });
    created.fitBounds(boundsOf(origin, destination), 56);
    overlays.push(
      new maps.Marker({ position: origin, map: created, label: { text: "A", color: "#fff" } }),
      new maps.Marker({ position: destination, map: created, label: { text: "B", color: "#fff" } }),
    );
    return created;
  };

  const drawStraightLine = () => {
    straightLine ??= new maps.Polyline({
      path: [origin, destination],
      map,
      strokeOpacity: 0,
      icons: [
        {
          icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: routeColor, scale: 3 },
          offset: "0",
          repeat: "14px",
        },
      ],
    });
  };

  const requestRoute = async () => {
    routeState = "loading";
    try {
      if (!maps.importLibrary) throw new Error("routes library unavailable");
      const routes = (await maps.importLibrary("routes")) as RoutesNamespace;
      if (disposed) return;
      const result = await new routes.DirectionsService().route({
        origin,
        destination,
        travelMode: "DRIVING",
      });
      if (disposed) return;
      const renderer = new routes.DirectionsRenderer({
        map,
        suppressMarkers: true,
        preserveViewport: false,
        polylineOptions: { strokeColor: routeColor, strokeWeight: 5, strokeOpacity: 0.85 },
      });
      renderer.setDirections(result);
      overlays.push(renderer);
      straightLine?.setMap(null);
      straightLine = null;
      routeState = "ready";
      const leg = result.routes[0]?.legs[0];
      if (leg?.distance?.text && leg.duration?.text)
        onRoute({ distance: leg.distance.text, duration: leg.duration.text });
    } catch (error) {
      if (disposed) return;
      routeState = hasNoRoute(error) ? "none" : "failed";
      drawStraightLine();
      onRouteFailed();
    }
  };

  return {
    key: routeKey(origin, destination),
    attach: (container) => {
      container.appendChild(element);
      map ??= createMap();
      // A failed route is asked for again on the next opening; a drawn, pending or impossible one never is.
      if (routeState === "idle" || routeState === "failed") void requestRoute();
    },
    detach: () => element.remove(),
    dispose: () => {
      disposed = true;
      overlays.forEach((overlay) => overlay.setMap(null));
      straightLine?.setMap(null);
      element.remove();
    },
  };
}
