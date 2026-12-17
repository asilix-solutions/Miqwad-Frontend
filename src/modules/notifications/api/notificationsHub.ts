/**
 * SignalR notifications hub transport layer. Mirrors
 * ../../chat/lib/chatHub.ts — the ONLY file here that imports
 * @microsoft/signalr — pure transport, no React, no Redux. Consumers get a
 * typed, framework-agnostic API via `notificationsHubManager`.
 *
 * Contract (backend "Frontend: Notifications reference", main a3eb13d):
 * `{API_ORIGIN}/hubs/notifications?lang=ar|en`, JWT via accessTokenFactory.
 * The language of the payload `title`/`body` is fixed when the connection
 * starts, so `setLanguage()` restarts it after a UI language switch. The server
 * only sends events (the client never invokes hub methods). Every known
 * event name is subscribed here once and fanned out as `(event, payload)`;
 * what each dashboard does with it lives in ../lib/notificationEvents.ts.
 *
 * Resilience: SignalR's automatic reconnect covers short drops. When it
 * gives up (onclose) or the very first start() fails, this manager keeps
 * retrying with a capped back-off and on the browser `online` event, until
 * disconnect() (logout). Events sent while disconnected are lost, so every
 * successful re-connection fires the "reconnected" listeners → callers
 * refetch their data.
 */
import {
  HttpTransportType,
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from "@microsoft/signalr";
import { storage, StorageKeys } from "@shared/lib/storage";

import { HUB_EVENTS } from "../lib/notificationEvents";

/**
 * Hub origin resolution, in priority order — identical strategy to
 * ../../chat/lib/chatHub.ts (CHAT_HUB_URL), applied to the notifications hub
 * instead of the chat hub:
 *   1. VITE_NOTIFICATIONS_HUB_URL — dedicated override.
 *   2. VITE_API_BASE_URL with a trailing "/api" stripped, when absolute.
 *   3. The confirmed test host, as a hardcoded fallback.
 */
const apiBase = import.meta.env.VITE_API_BASE_URL;
const apiOrigin = apiBase?.startsWith("http") ? apiBase.replace(/\/api\/?$/, "") : undefined;

export const NOTIFICATIONS_HUB_URL = `${
  import.meta.env.VITE_NOTIFICATIONS_HUB_URL ?? apiOrigin ?? "https://miqwad-test.runasp.net"
}/hubs/notifications`;

export type HubLanguage = "ar" | "en";

/** Anything but "en" is Arabic, matching the backend's own fallback. */
function hubUrl(language: HubLanguage): string {
  return `${NOTIFICATIONS_HUB_URL}?lang=${language}`;
}

type EventHandler = (event: string, payload: unknown) => void;
type VoidHandler = () => void;
type Unsubscribe = () => void;

// Left false for the same reason as chatHub.ts: the live runasp.net host
// rejects skipNegotiation behind its proxy/load-balancer.
const SKIP_NEGOTIATION = false;

/** Back-off (ms) for restarting after SignalR's own reconnect gave up. */
const RESTART_DELAYS = [5_000, 15_000, 30_000, 60_000];

/**
 * Manages a single, lazily-created SignalR HubConnection to the
 * notifications hub. Idempotent connect/disconnect; guards against creating
 * duplicate connections.
 */
class NotificationsHubManager {
  private connection: HubConnection | null = null;

  // See chatHub.ts's ChatHubManager.startPromise for the rationale — shares
  // one in-flight start() across overlapping callers (e.g. StrictMode).
  private startPromise: Promise<void> | null = null;

  private readonly eventListeners = new Set<EventHandler>();

  /** True between connect() and disconnect(): the tab wants a live hub. */
  private wanted = false;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private restartAttempt = 0;
  /** A connection that dropped (or never started) must trigger a refetch once back. */
  private missedEvents = false;
  private language: HubLanguage = "ar";
  private readonly reconnectingListeners = new Set<VoidHandler>();
  private readonly reconnectedListeners = new Set<VoidHandler>();
  private readonly closedListeners = new Set<VoidHandler>();

  private getConnection(): HubConnection {
    if (!this.connection) {
      const connection = new HubConnectionBuilder()
        .withUrl(hubUrl(this.language), {
          accessTokenFactory: () => storage.get<string>(StorageKeys.accessToken) ?? "",
          ...(SKIP_NEGOTIATION
            ? { skipNegotiation: true, transport: HttpTransportType.WebSockets }
            : {}),
        })
        .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
        .configureLogging(LogLevel.Information)
        .build();

      for (const event of HUB_EVENTS) {
        connection.on(event, (payload: unknown) => {
          this.eventListeners.forEach((cb) => cb(event, payload));
        });
      }

      connection.onreconnecting(() => {
        this.reconnectingListeners.forEach((cb) => cb());
      });
      connection.onreconnected(() => {
        this.restartAttempt = 0;
        this.reconnectedListeners.forEach((cb) => cb());
      });
      connection.onclose(() => {
        this.closedListeners.forEach((cb) => cb());
        this.missedEvents = true;
        this.scheduleRestart();
      });

      this.connection = connection;
    }
    return this.connection;
  }

  /** Starts (or joins an in-flight start of) the shared connection. */
  async connect(): Promise<void> {
    this.wanted = true;
    this.attachOnlineListener();
    const connection = this.getConnection();
    if (connection.state === HubConnectionState.Connected) return;
    if (this.startPromise) return this.startPromise;
    // Reconnecting/Connecting: SignalR is already working on it.
    if (connection.state !== HubConnectionState.Disconnected) return;

    this.startPromise = connection
      .start()
      .then(() => {
        this.clearRestartTimer();
        this.restartAttempt = 0;
        if (this.missedEvents) {
          this.missedEvents = false;
          this.reconnectedListeners.forEach((cb) => cb());
        }
      })
      .catch((error: unknown) => {
        this.missedEvents = true;
        this.scheduleRestart();
        throw error;
      })
      .finally(() => {
        this.startPromise = null;
      });
    return this.startPromise;
  }

  async disconnect(): Promise<void> {
    this.wanted = false;
    this.clearRestartTimer();
    this.restartAttempt = 0;
    this.missedEvents = false;
    this.detachOnlineListener();
    if (!this.connection) return;

    if (this.startPromise) {
      try {
        await this.startPromise;
      } catch {
        // start() failed on its own; nothing to stop.
      }
    }

    if (this.connection.state !== HubConnectionState.Disconnected) {
      await this.connection.stop();
    }

    // Rebuild on next connect() rather than reusing a stopped instance.
    this.connection = null;

    this.eventListeners.clear();
    this.reconnectingListeners.clear();
    this.reconnectedListeners.clear();
    this.closedListeners.clear();
  }

  /**
   * Sets the language of server-built `title`/`body`. A live connection is
   * restarted (listeners kept) because the backend reads `lang` only at
   * connection start; the restart counts as a gap → "reconnected" fires.
   */
  async setLanguage(language: HubLanguage): Promise<void> {
    if (language === this.language) return;
    this.language = language;
    const previous = this.connection;
    if (!previous) return;
    this.connection = null;
    if (this.startPromise) {
      try {
        await this.startPromise;
      } catch {
        // Failed start: nothing to stop.
      }
    }
    // Detach first so the old connection's onclose cannot schedule a restart.
    const wanted = this.wanted;
    this.wanted = false;
    if (previous.state !== HubConnectionState.Disconnected) await previous.stop();
    this.wanted = wanted;
    if (!this.wanted) return;
    this.missedEvents = true;
    this.clearRestartTimer();
    await this.connect().catch(() => undefined);
  }

  private scheduleRestart(): void {
    if (!this.wanted || this.restartTimer) return;
    const delay = RESTART_DELAYS[Math.min(this.restartAttempt, RESTART_DELAYS.length - 1)];
    this.restartAttempt += 1;
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      if (!this.wanted) return;
      // The access token is re-read by accessTokenFactory on every start, so
      // a token refreshed meanwhile by the axios interceptor is picked up.
      this.connect().catch(() => undefined);
    }, delay);
  }

  private clearRestartTimer(): void {
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }

  private readonly handleOnline = () => {
    if (!this.wanted || this.getState() !== HubConnectionState.Disconnected) return;
    this.clearRestartTimer();
    this.connect().catch(() => undefined);
  };

  private onlineListenerAttached = false;

  private attachOnlineListener(): void {
    if (this.onlineListenerAttached || typeof window === "undefined") return;
    window.addEventListener("online", this.handleOnline);
    this.onlineListenerAttached = true;
  }

  private detachOnlineListener(): void {
    if (!this.onlineListenerAttached) return;
    window.removeEventListener("online", this.handleOnline);
    this.onlineListenerAttached = false;
  }

  /** Every hub event, as `(eventName, rawPayload)`. */
  onEvent(cb: EventHandler): Unsubscribe {
    this.getConnection();
    this.eventListeners.add(cb);
    return () => this.eventListeners.delete(cb);
  }

  onReconnecting(cb: VoidHandler): Unsubscribe {
    this.getConnection();
    this.reconnectingListeners.add(cb);
    return () => this.reconnectingListeners.delete(cb);
  }

  /** Fired after any re-connection that may have missed events (refetch then). */
  onReconnected(cb: VoidHandler): Unsubscribe {
    this.getConnection();
    this.reconnectedListeners.add(cb);
    return () => this.reconnectedListeners.delete(cb);
  }

  onClosed(cb: VoidHandler): Unsubscribe {
    this.getConnection();
    this.closedListeners.add(cb);
    return () => this.closedListeners.delete(cb);
  }

  /** Live signalR connection state — never a stale promise resolution. */
  getState(): HubConnectionState {
    return this.connection?.state ?? HubConnectionState.Disconnected;
  }

  isConnected(): boolean {
    return this.getState() === HubConnectionState.Connected;
  }
}

export const notificationsHubManager = new NotificationsHubManager();
