import type { ResolvedChatbotConfig } from "../config/types";
import type { CourseItem, LearningPath, PathStep } from "../services/parseSuggestions";
import { encryptLeadPayload } from "../services/leadEncryption";
import { ChatHttpError } from "../services/chatbot.service";
import type {
  AnalyticsEventPayload,
  ChatAdapter,
  ChatRequest,
  FeedbackPayload,
  LeadPayload,
  LeadResponse,
  LinkClickPayload,
  NormalizedStreamEvent,
  StreamHandlers,
} from "./types";
import {
  dispatchStreamEvent,
  normalizeStreamEvent,
  parseDefaultSseEvent,
  type EventDispatchState,
} from "./protocol";

const MAX_INLINE_ANALYTICS_LENGTH = 2000;

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

function defaultBuildRequestBody(request: ChatRequest): unknown {
  const body: Record<string, unknown> = { messages: request.messages };
  if (request.conversationId) body.conversation_id = request.conversationId;
  if (request.metadata) body.metadata = request.metadata;
  return body;
}

function extractJsonText(data: unknown): { text?: string; events?: NormalizedStreamEvent[] } | null {
  if (typeof data === "string") return { text: data };
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.events)) {
    const events = obj.events
      .map((item) => normalizeStreamEvent(item))
      .filter((item): item is NormalizedStreamEvent => Boolean(item));
    return { events };
  }
  for (const key of ["content", "reply", "answer", "text", "message"]) {
    if (typeof obj[key] === "string") return { text: obj[key] as string };
  }
  return null;
}

export interface RestAdapterOptions {
  config: ResolvedChatbotConfig;
}

/**
 * Built-in REST adapter reproducing the original Mento backend contract:
 * SSE chat stream, session lifecycle, lead capture, feedback and analytics.
 */
export function createRestAdapter({ config }: RestAdapterOptions): Required<ChatAdapter> {
  const endpoints = config.endpoints;
  const auth = config.auth;
  const mapping = config.mapping;

  const credentials = (): RequestCredentials => auth.credentials ?? "same-origin";

  const hasAuthConfig = (): boolean =>
    Boolean(auth.token || auth.getToken || auth.headers);

  const buildHeaders = async (extra?: Record<string, string>): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { ...(extra ?? {}) };
    if (typeof auth.headers === "function") {
      try {
        Object.assign(headers, await auth.headers());
      } catch {
        /* header provider failure is non-fatal; request proceeds without extra headers */
      }
    } else if (auth.headers) {
      Object.assign(headers, auth.headers);
    }
    let token = auth.token;
    if (auth.getToken) {
      try {
        const resolved = await auth.getToken();
        if (resolved !== undefined && resolved !== null) token = resolved ?? token;
      } catch {
        /* fall back to static token if available */
      }
    }
    if (token) {
      const header = auth.header || "Authorization";
      const scheme = auth.scheme === undefined ? "Bearer" : auth.scheme;
      headers[header] = scheme ? `${scheme} ${token}` : token;
    }
    return headers;
  };

  const postBeaconOrFetch = (url: string, body: string): void => {
    try {
      if (!hasAuthConfig() && typeof navigator !== "undefined" && navigator.sendBeacon) {
        const blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon(url, blob)) return;
      }
    } catch {
      /* fall through to fetch */
    }
    void (async () => {
      try {
        const headers = await buildHeaders({ "content-type": "application/json" });
        await fetch(url, { method: "POST", headers, body, keepalive: true, credentials: credentials() });
      } catch {
        /* analytics is best-effort; never block the UI */
      }
    })();
  };

  const streamChat = async (
    request: ChatRequest,
    handlers: StreamHandlers,
    signal?: AbortSignal
  ): Promise<string> => {
    const body = mapping?.buildRequestBody ? mapping.buildRequestBody(request) : defaultBuildRequestBody(request);
    const headers = await buildHeaders({ "Content-Type": "application/json" });
    const response = await fetch(endpoints.chat, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal,
      credentials: credentials(),
    });

    if (!response.ok) {
      throw new ChatHttpError(response.status, `Chat request failed with status ${response.status}`);
    }
    if (!response.body) {
      throw new Error("Chat response had no body");
    }

    const state: EventDispatchState = { answer: "", finished: false };
    const handleNormalized = (event: NormalizedStreamEvent | null | undefined) => {
      if (event) dispatchStreamEvent(event, handlers, state);
    };

    const contentType = response.headers.get("content-type") || "";
    // Plain JSON responses are supported for REST backends without streaming.
    if (contentType.includes("application/json") && !contentType.includes("text/event-stream")) {
      const data = await response.json().catch(() => null);
      const mapped = mapping?.parseResponse ? mapping.parseResponse(data) : null;
      const parsed = mapped !== null ? mapped : extractJsonText(data);
      if (typeof parsed === "string") {
        handleNormalized({ type: "token", text: parsed });
      } else if (Array.isArray(parsed)) {
        parsed.forEach(handleNormalized);
      } else if (parsed && !Array.isArray(parsed) && "events" in parsed && parsed.events) {
        parsed.events.forEach(handleNormalized);
      } else if (parsed && !Array.isArray(parsed) && "text" in parsed && parsed.text) {
        handleNormalized({ type: "token", text: parsed.text });
      }
      if (!state.answer.trim()) throw new Error("Empty response from assistant");
      return state.answer;
    }

    const raw = response.body;
    const reader = raw.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const parseEvent = mapping?.parseEvent ?? parseDefaultSseEvent;

    const handleSseData = (data: string) => {
      const parsed = parseEvent(data);
      if (!parsed) return;
      if (Array.isArray(parsed)) parsed.forEach(handleNormalized);
      else handleNormalized(parsed);
    };

    const handleEvent = (rawEvent: string) => {
      // An SSE event can span multiple "data:" lines; join them per the spec.
      const data = rawEvent
        .split(/\r?\n/)
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).replace(/^ /, ""))
        .join("\n");
      if (!data) return;
      handleSseData(data);
    };

    while (!state.finished) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? "";
      for (const evt of events) handleEvent(evt);
    }

    // Flush a trailing event that wasn't followed by a blank line.
    if (!state.finished && buffer.trim()) handleEvent(buffer);

    if (!state.answer.trim()) throw new Error("Empty response from assistant");
    return state.answer;
  };

  const createSession = async (metadata?: unknown): Promise<string | null> => {
    try {
      const headers = await buildHeaders({ "content-type": "application/json" });
      const res = await fetch(endpoints.session, {
        method: "POST",
        headers,
        body: JSON.stringify({ metadata }),
        cache: "no-store",
        credentials: credentials(),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { session_id?: unknown };
      return typeof data.session_id === "string" ? data.session_id : null;
    } catch {
      return null;
    }
  };

  const restoreSession = async (conversationId: string): Promise<boolean> => {
    try {
      const headers = await buildHeaders();
      const res = await fetch(joinUrl(endpoints.session, `${encodeURIComponent(conversationId)}/history`), {
        headers,
        cache: "no-store",
        credentials: credentials(),
      });
      return res.ok;
    } catch {
      return false;
    }
  };

  const endSession = async (conversationId: string): Promise<void> => {
    try {
      const headers = await buildHeaders();
      await fetch(joinUrl(endpoints.session, `${encodeURIComponent(conversationId)}/end`), {
        method: "POST",
        headers,
        cache: "no-store",
        credentials: credentials(),
      });
    } catch {
      /* best effort; an idle session is reaped by the backend */
    }
  };

  const submitLead = async (data: LeadPayload): Promise<LeadResponse> => {
    const body = await encryptLeadPayload(
      data as unknown as Record<string, unknown>,
      config.leadEncryptionPublicKey
    );
    const headers = await buildHeaders({ "Content-Type": "application/json" });
    const response = await fetch(endpoints.lead, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: credentials(),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: "Failed to submit lead" }));
      throw new Error(
        (error as { error?: string }).error || `Lead request failed with status ${response.status}`
      );
    }
    const result = (await response.json().catch(() => ({}))) as Partial<LeadResponse>;
    return { saved: Boolean(result.saved), ...(result.message ? { message: result.message } : {}) };
  };

  const submitFeedback = async (data: FeedbackPayload): Promise<boolean> => {
    try {
      const headers = await buildHeaders({ "content-type": "application/json" });
      const res = await fetch(endpoints.feedback, {
        method: "POST",
        headers,
        body: JSON.stringify(data),
        cache: "no-store",
        credentials: credentials(),
      });
      if (!res.ok) return false;
      const json = (await res.json().catch(() => null)) as { saved?: boolean } | null;
      return Boolean(json?.saved);
    } catch {
      return false;
    }
  };

  const trackEvent = (event: AnalyticsEventPayload): void => {
    postBeaconOrFetch(endpoints.analytics, JSON.stringify(event));
  };

  const trackLinkClick = (payload: LinkClickPayload): void => {
    const normalized: LinkClickPayload = {
      ...payload,
      url: payload.url.slice(0, MAX_INLINE_ANALYTICS_LENGTH),
      ...(payload.label ? { label: payload.label.slice(0, 500) } : {}),
      ...(payload.page_path ? { page_path: payload.page_path.slice(0, MAX_INLINE_ANALYTICS_LENGTH) } : {}),
    };
    postBeaconOrFetch(endpoints.linkClick, JSON.stringify(normalized));
  };

  return {
    streamChat,
    createSession,
    restoreSession,
    endSession,
    submitLead,
    submitFeedback,
    trackEvent,
    trackLinkClick,
  };
}

// Re-export course/path helpers for custom adapters that want to reuse types.
export type { CourseItem, LearningPath, PathStep };
