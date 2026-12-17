import type { ChatbotWidgetConfig, WidgetEventName } from "../config/types";
import type {
  AnalyticsEventPayload,
  ChatAdapter,
  LinkClickPayload,
} from "../adapters/types";

/**
 * First-party, GA-style event tracking for the chat widget.
 *
 * Events are routed to the configured adapter (`adapter.trackEvent`) or the
 * built-in REST endpoint. Delivery is best-effort so tracking never blocks or
 * breaks the UI. Only flat primitive params are sent; message bodies and other
 * PII are never included.
 */

const VISITOR_KEY_PREFIX = "mc_visitor_id";
const MAX_STRING = 200;

export type EventParams = Record<string, string | number | boolean>;

export interface TrackerOptions {
  instanceId?: string;
  namespace?: string;
  enabled?: boolean;
  adapter?: Pick<ChatAdapter, "trackEvent" | "trackLinkClick">;
  onEvent?: (eventName: string, params?: EventParams) => void;
  conversationId?: () => string | null;
}

function visitorStorageKey(namespace?: string): string {
  if (!namespace || namespace === "default") return VISITOR_KEY_PREFIX;
  return `${VISITOR_KEY_PREFIX}:${namespace}`;
}

function visitorId(namespace?: string): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const key = visitorStorageKey(namespace);
    let id = localStorage.getItem(key);
    if (!id) {
      const cryptoObj = globalThis.crypto as Crypto | undefined;
      id =
        cryptoObj?.randomUUID?.() ??
        `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return undefined;
  }
}

export function cleanParams(params?: EventParams): Record<string, string | number | boolean> | undefined {
  if (!params) return undefined;
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") clean[key] = value.slice(0, MAX_STRING);
    else if (typeof value === "number" || typeof value === "boolean") clean[key] = value;
  }
  return Object.keys(clean).length ? clean : undefined;
}

/** Record one interaction. Safe to call on the server (no-op there). */
export function trackEvent(
  tracker: TrackerOptions,
  eventName: string,
  params?: EventParams
): void {
  if (typeof window === "undefined") return;
  if (tracker.enabled === false) return;

  const cleaned = cleanParams(params);
  try {
    tracker.onEvent?.(eventName, cleaned);
  } catch {
    /* consumer callback errors must never break the widget */
  }

  const payload: AnalyticsEventPayload = {
    event_name: eventName,
    ...(cleaned ? { params: cleaned } : {}),
    conversation_id: tracker.conversationId?.() || undefined,
    visitor_id: visitorId(tracker.namespace),
    page_url: window.location.href.slice(0, 2000),
    referrer: document.referrer ? document.referrer.slice(0, 2000) : undefined,
  };

  try {
    tracker.adapter?.trackEvent?.(payload);
  } catch {
    /* analytics is best-effort; never block the UI */
  }
}

export interface LinkClickTrackerOptions extends TrackerOptions {
  conversationId: () => string | null;
}

/** Report a click on an assistant-rendered link. */
export function trackLinkClick(
  tracker: LinkClickTrackerOptions,
  payload: Omit<LinkClickPayload, "conversation_id"> & { conversation_id?: string }
): void {
  if (typeof window === "undefined") return;
  if (tracker.enabled === false) return;
  const conversationId = payload.conversation_id || tracker.conversationId() || "";
  if (!conversationId) return;
  const normalized: LinkClickPayload = {
    ...payload,
    conversation_id: conversationId,
    page_path: payload.page_path ?? `${window.location.pathname}${window.location.search}`.slice(0, 2000),
  };
  try {
    tracker.adapter?.trackLinkClick?.(normalized);
  } catch {
    /* tracking must never block navigation */
  }
}

export type { WidgetEventName };
export type { ChatbotWidgetConfig };
