/**
 * @file useGooglePlacesApi.ts
 * @description Hook for dynamically and safely loading modern Google Maps & Places Platform API scripts.
 * Features:
 * - Zero network requests if API key is not configured in VITE_GOOGLE_MAPS_API_KEY.
 * - Optional `enabled` flag so a screen loads the script only when its map is needed.
 * - Idempotent script injection with deduplication.
 * - Loads 'places', 'maps', and 'marker' libraries under weekly version.
 * - Supports modern dynamic importLibrary (places, maps).
 * - Clean status transitions: 'unconfigured' | 'loading' | 'ready' | 'error'.
 * - Preserves RTL / Arabic language configuration.
 */

import { useEffect, useState } from "react";
import { getGoogleMapsApiKey } from "../lib/googlePlacesConfig";
import type {
  GoogleMapsWindow,
  PlacesLoaderStatus,
  GooglePlacesErrorType,
  UseGooglePlacesApiReturn,
} from "../types/googlePlaces";

const SCRIPT_ID = "google-maps-platform-script";

const READY_CALLBACK = "__maqwadGoogleMapsReady";

// One script load shared by every hook instance; cleared on failure so a later mount can retry.
let scriptPromise: Promise<void> | null = null;

/**
 * With `loading=async` the script's own `load` event fires before `google.maps` is usable.
 * Google signals readiness only through the `callback` parameter.
 */
function loadGoogleMapsScript(apiKey: string): Promise<void> {
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const callbacks = window as unknown as Record<string, (() => void) | undefined>;
    callbacks[READY_CALLBACK] = () => {
      delete callbacks[READY_CALLBACK];
      resolve();
    };
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places,maps,marker&v=weekly&language=ar&loading=async&callback=${READY_CALLBACK}`;
    script.addEventListener("error", () => {
      script.remove();
      delete callbacks[READY_CALLBACK];
      scriptPromise = null;
      reject(new Error("Failed to load Google Maps script from Google Cloud Platform"));
    });
    document.head.appendChild(script);
  });
  return scriptPromise;
}

async function importGoogleMapsLibraries(): Promise<void> {
  const maps = (window as unknown as GoogleMapsWindow).google?.maps;
  if (maps?.importLibrary) {
    await Promise.all([
      maps.importLibrary("places"),
      maps.importLibrary("maps"),
      maps.importLibrary("marker").catch(() => null),
    ]);
  }
  // Never report "ready" for a half-loaded API: screens would render an empty map.
  if (!maps?.Map || !maps.places?.PlaceAutocompleteElement) {
    throw new Error("Google Maps libraries are unavailable after loading");
  }
}

// Tracks whether Google Maps authorization failed during this session across component re-mounts.
let sessionAuthFailure = false;

interface UseGooglePlacesApiOptions {
  /** Nothing is loaded while false; status stays "loading" until it turns true. */
  enabled?: boolean;
}

export function useGooglePlacesApi({
  enabled = true,
}: UseGooglePlacesApiOptions = {}): UseGooglePlacesApiReturn {
  const apiKey = getGoogleMapsApiKey();
  const isConfigured = Boolean(apiKey);

  const [scriptStatus, setScriptStatus] = useState<"loading" | "ready" | "error">(() => {
    if (!apiKey) return "loading";
    if (sessionAuthFailure) return "error";
    if (typeof window === "undefined") return "loading";
    const win = window as unknown as GoogleMapsWindow;
    return win.google?.maps?.Map && win.google.maps.places?.PlaceAutocompleteElement
      ? "ready"
      : "loading";
  });

  const [errorType, setErrorType] = useState<GooglePlacesErrorType | null>(() => {
    if (!apiKey) return "unconfigured";
    if (sessionAuthFailure) return "auth_error";
    return null;
  });

  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (sessionAuthFailure) return "Google Maps Platform authentication failure";
    return null;
  });

  useEffect(() => {
    if (!apiKey || !enabled) {
      return;
    }

    if (sessionAuthFailure) {
      // May have failed elsewhere after this instance mounted disabled.
      Promise.resolve().then(() => {
        setScriptStatus("error");
        setErrorType("auth_error");
        setErrorMessage("Google Maps Platform authentication failure");
      });
      return;
    }

    if (typeof window === "undefined") {
      return;
    }

    const win = window as unknown as GoogleMapsWindow;

    // Register gm_authFailure handler to detect Google Maps authorization failures.
    // Preserves any existing handler and performs cleanup on unmount.
    const prevGmAuthFailure = win.gm_authFailure;
    const handleAuthFailure = () => {
      sessionAuthFailure = true;
      if (typeof prevGmAuthFailure === "function") {
        try {
          prevGmAuthFailure();
        } catch {
          // Suppress errors in third-party handlers
        }
      }
      setScriptStatus("error");
      setErrorType("auth_error");
      setErrorMessage("Google Maps Platform authentication failure");
      if (import.meta.env.DEV) {
        console.warn(
          "[GooglePlaces] Google Maps authentication failed (gm_authFailure). Verify API key, HTTP referrer restrictions, and billing in Google Cloud Console.",
        );
      }
    };
    win.gm_authFailure = handleAuthFailure;

    let cancelled = false;

    const fail = (type: GooglePlacesErrorType, err: unknown, fallbackMessage: string) => {
      if (cancelled || sessionAuthFailure) return;
      setScriptStatus("error");
      setErrorType(type);
      setErrorMessage(err instanceof Error ? err.message : fallbackMessage);
      if (import.meta.env.DEV) {
        console.warn(`[GooglePlaces] ${fallbackMessage}:`, err);
      }
    };

    const load = async () => {
      try {
        // google.maps exists half-built while loading, so a started load is always awaited.
        if (scriptPromise || !win.google?.maps) await loadGoogleMapsScript(apiKey);
      } catch (err) {
        fail("script_load_error", err, "Failed to load Google Maps script");
        return;
      }
      try {
        await importGoogleMapsLibraries();
      } catch (err) {
        fail("library_error", err, "Google Maps library initialization failed");
        return;
      }
      if (cancelled || sessionAuthFailure) return;
      setScriptStatus("ready");
      setErrorType(null);
      setErrorMessage(null);
    };
    void load();

    return () => {
      cancelled = true;
      if (win.gm_authFailure === handleAuthFailure) {
        win.gm_authFailure = prevGmAuthFailure;
      }
    };
  }, [apiKey, enabled]);

  const status: PlacesLoaderStatus = !isConfigured ? "unconfigured" : scriptStatus;
  const effectiveErrorType: GooglePlacesErrorType | null = !isConfigured
    ? "unconfigured"
    : errorType;

  return {
    status,
    isConfigured,
    isReady: status === "ready",
    isLoading: status === "loading",
    error: errorMessage,
    errorType: effectiveErrorType,
  };
}
