import type { AuthConfig, ResolvedChatbotConfig } from "../config/types";
import { ChatHttpError } from "../services/chatbot.service";
import type {
  ApiConfig,
  ApiHandler,
  ApiHandlerContext,
  ApiRequestContext,
  ChatAdapter,
  ChatRequest,
  ChatbotApiResponse,
  StreamHandlers,
} from "./types";
import { authCredentials, buildRequestHeaders } from "./http";
import {
  dispatchStreamEvent,
  parseDefaultSseEvent,
  type EventDispatchState,
} from "./protocol";

export const DEFAULT_API_TIMEOUT_MS = 30000;

const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g;
const EXACT_PLACEHOLDER = /^\s*\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}\s*$/;
const MESSAGE_KEYS = ["message", "reply", "content", "answer", "text", "response", "output", "botMessage", "bot_message"];
const CONVERSATION_KEYS = ["conversationId", "conversation_id", "sessionId", "session_id"];

type TemplateValues = Record<string, unknown>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof RegExp) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function lastUserMessageText(request: ChatRequest): string {
  if (request.userMessage?.content) return request.userMessage.content;
  for (let index = request.messages.length - 1; index >= 0; index -= 1) {
    const turn = request.messages[index];
    if (turn.role === "user") return turn.content;
  }
  return "";
}

function lookupPath(values: TemplateValues, path: string): unknown {
  const parts = path.split(".");
  let current: unknown = values;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function stringifyTemplateValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Replace `{{path}}` placeholders recursively in strings, arrays and plain objects. */
export function resolveApiTemplate(
  value: unknown,
  values: TemplateValues,
  options: { encode?: boolean } = {}
): unknown {
  if (typeof value === "string") {
    const exact = value.match(EXACT_PLACEHOLDER);
    if (exact) {
      const resolved = lookupPath(values, exact[1]);
      if (options.encode) return encodeURIComponent(stringifyTemplateValue(resolved));
      return resolved === undefined ? "" : resolved;
    }
    return value.replace(PLACEHOLDER, (_match, path: string) => {
      const text = stringifyTemplateValue(lookupPath(values, path));
      return options.encode ? encodeURIComponent(text) : text;
    });
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveApiTemplate(item, values, options));
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = resolveApiTemplate(item, values, options);
    }
    return out;
  }
  return value;
}

function buildTemplateValues(request: ChatRequest, message: string, botId: string): TemplateValues {
  const conversationId = request.conversationId ?? null;
  const history = request.messages;
  return {
    message,
    lastUserMessage: message,
    userMessage: request.userMessage?.content ?? message,
    conversationId,
    conversation_id: conversationId,
    history,
    // API payloads normally expect simple role/content turns for `messages`.
    messages: history,
    uiMessages: request.uiMessages,
    metadata: request.metadata ?? null,
    botId,
  };
}

/**
 * Normalize a custom API response into the common chatbot response shape.
 * Supports `{ message, conversationId, metadata }`, common text keys and a
 * plain string response; also reads `conversation_id`/`session_id` aliases.
 */
export function normalizeApiResponse(raw: unknown): ChatbotApiResponse {
  if (typeof raw === "string") {
    return { message: raw, conversationId: null, metadata: {} };
  }
  if (!isPlainObject(raw)) {
    return { message: "", conversationId: null, metadata: {} };
  }

  let message = "";
  for (const key of MESSAGE_KEYS) {
    const value = raw[key];
    if (typeof value === "string" && value.length) {
      message = value;
      break;
    }
    if (isPlainObject(value) && typeof value.content === "string" && value.content.length) {
      message = value.content;
      break;
    }
  }
  if (!message && Array.isArray(raw.choices)) {
    const first = raw.choices[0];
    if (
      isPlainObject(first) &&
      isPlainObject(first.message) &&
      typeof first.message.content === "string"
    ) {
      message = first.message.content;
    }
  }

  let conversationId: string | null = null;
  for (const key of CONVERSATION_KEYS) {
    const value = raw[key];
    if (typeof value === "string" && value.trim()) {
      conversationId = value.trim();
      break;
    }
    if (typeof value === "number") {
      conversationId = String(value);
      break;
    }
  }

  const metadata = isPlainObject(raw.metadata) ? { ...raw.metadata } : {};
  return { message, conversationId, metadata };
}

function finalizeResponse(
  response: ChatbotApiResponse,
  request: ChatRequest,
  handlers: StreamHandlers,
  streamed: string
): string {
  const message = response.message.trim() ? response.message : streamed;
  if (!message.trim()) throw new Error("Empty response from assistant");
  const normalized: ChatbotApiResponse = {
    message,
    conversationId: response.conversationId ?? request.conversationId ?? null,
    metadata: response.metadata,
  };
  handlers.onResponse?.(normalized);
  if (!streamed) handlers.onToken(message);
  return message;
}

function validateApiUrl(raw: unknown): string {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("apiConfig.url is required and must be a non-empty string.");
  }
  const value = raw.trim();
  if (/[\u0000-\u0020\u007f]/.test(value)) {
    throw new Error("apiConfig.url must not contain whitespace or control characters.");
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error("apiConfig.url is not a valid URL.");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("apiConfig.url must use http or https.");
    }
    if (url.username || url.password) {
      throw new Error("apiConfig.url must not include credentials.");
    }
    if (url.hash) {
      throw new Error("apiConfig.url must not include a fragment.");
    }
    return value;
  }
  if (value.startsWith("//")) {
    throw new Error("apiConfig.url must not be a protocol-relative URL.");
  }
  if (!value.startsWith("/")) {
    throw new Error("apiConfig.url must be an absolute URL or a same-origin path starting with /.");
  }
  return value;
}

function resolveMethod(raw: unknown): string {
  if (raw === undefined) return "POST";
  const method = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  if (!HTTP_METHODS.has(method)) {
    throw new Error(
      "apiConfig.method must be one of GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS."
    );
  }
  return method;
}

function resolveTimeout(raw: unknown): number {
  if (raw === undefined) return DEFAULT_API_TIMEOUT_MS;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    throw new Error("apiConfig.timeoutMs must be a positive number of milliseconds.");
  }
  return raw;
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const target = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === target);
}

async function resolveApiHeaders(
  headers: ApiConfig["headers"],
  values: TemplateValues
): Promise<Record<string, string>> {
  let raw: unknown = headers;
  if (typeof headers === "function") {
    try {
      raw = await headers();
    } catch {
      raw = undefined;
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const templated = resolveApiTemplate(raw, values);
  const out: Record<string, string> = {};
  if (!isPlainObject(templated)) return out;
  for (const [key, value] of Object.entries(templated)) {
    if (value === undefined || value === null) continue;
    out[key] = typeof value === "string" ? value : stringifyTemplateValue(value);
  }
  return out;
}

function appendQueryParams(url: string, query: unknown): string {
  if (!isPlainObject(query)) return url;
  const entries = Object.entries(query).filter(([, value]) => value !== undefined && value !== null);
  if (!entries.length) return url;
  const relative = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) && !url.startsWith("//");
  let parsed: URL;
  try {
    parsed = relative ? new URL(url, "http://localhost") : new URL(url);
  } catch {
    return url;
  }
  for (const [key, value] of entries) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) {
          parsed.searchParams.append(key, stringifyTemplateValue(item));
        }
      }
    } else {
      parsed.searchParams.append(key, stringifyTemplateValue(value));
    }
  }
  return relative ? `${parsed.pathname}${parsed.search}${parsed.hash}` : parsed.toString();
}

function defaultApiBody(values: TemplateValues): Record<string, unknown> {
  const body: Record<string, unknown> = {
    message: values.message,
    messages: values.history,
  };
  if (values.conversationId !== null && values.conversationId !== undefined && values.conversationId !== "") {
    body.conversationId = values.conversationId;
  }
  if (values.metadata !== undefined && values.metadata !== null) {
    body.metadata = values.metadata;
  }
  return body;
}

function createTimeoutSignal(externalSignal: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onAbort);
    },
  };
}

function parseResponseText(text: string, contentType: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (contentType.toLowerCase().includes("json")) {
    try {
      return JSON.parse(text);
    } catch {
      throw new Error("API response was not valid JSON.");
    }
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return text;
  }
}

function extractErrorMessage(parsed: unknown, fallbackText: string): string {
  if (isPlainObject(parsed)) {
    for (const key of ["error", "detail", "message"]) {
      const value = parsed[key];
      if (typeof value === "string" && value.trim()) return value.trim();
      if (isPlainObject(value) && typeof value.message === "string" && value.message.trim()) {
        return value.message.trim();
      }
      if (Array.isArray(value) && value.length) {
        const first = value[0];
        if (isPlainObject(first) && typeof first.msg === "string" && first.msg.trim()) {
          return first.msg.trim();
        }
      }
    }
  }
  const text = typeof parsed === "string" ? parsed : fallbackText;
  return text.trim().slice(0, 200);
}

function mapRequestError(error: unknown, abort: { didTimeout(): boolean }, timeoutMs: number): unknown {
  if (abort.didTimeout()) {
    return new Error(`API request timed out after ${timeoutMs}ms.`);
  }
  if ((error as { name?: string } | null)?.name === "AbortError") return error;
  if (error instanceof TypeError) {
    return new Error(
      "Unable to reach the API. Check the API URL, network connection, and CORS configuration."
    );
  }
  return error;
}

async function consumeSseResponse(
  response: Response,
  handlers: StreamHandlers
): Promise<string> {
  if (!response.body) throw new Error("API response had no body.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const state: EventDispatchState = { answer: "", finished: false };
  let buffer = "";

  const handleEvent = (rawEvent: string) => {
    const data = rawEvent
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) return;
    const event = parseDefaultSseEvent(data);
    if (event) dispatchStreamEvent(event, handlers, state);
  };

  try {
    while (!state.finished) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? "";
      for (const evt of events) handleEvent(evt);
    }
    if (!state.finished && buffer.trim()) handleEvent(buffer);
  } finally {
    reader.releaseLock();
  }

  if (!state.answer.trim()) throw new Error("Empty response from assistant");
  return state.answer;
}

function mergeAuth(config: ResolvedChatbotConfig, api: ApiConfig): AuthConfig {
  return api.auth ? { ...config.auth, ...api.auth } : config.auth;
}

function createApiConfigStreamChat(config: ResolvedChatbotConfig): ChatAdapter["streamChat"] {
  return async (request, handlers, signal) => {
    const api = config.apiConfig;
    if (!api || typeof api !== "object" || Array.isArray(api)) {
      throw new Error("apiConfig must be an object.");
    }

    const method = resolveMethod(api.method);
    const timeoutMs = resolveTimeout(api.timeoutMs);
    const message = lastUserMessageText(request);
    const botId = config.botId ?? config.id;
    const values = buildTemplateValues(request, message, botId);

    const rawUrl = validateApiUrl(api.url);
    const templatedUrl = resolveApiTemplate(rawUrl, values, { encode: true });
    const templatedBody =
      api.body === undefined ? defaultApiBody(values) : resolveApiTemplate(api.body, values);
    const templatedQuery =
      api.query === undefined ? undefined : resolveApiTemplate(api.query, values);

    const bodyless = method === "GET" || method === "HEAD";
    let finalUrl = typeof templatedUrl === "string" ? templatedUrl : rawUrl;
    let requestBody: string | undefined;

    if (bodyless) {
      const combinedQuery: Record<string, unknown> = {};
      if (isPlainObject(templatedQuery)) Object.assign(combinedQuery, templatedQuery);
      if (isPlainObject(templatedBody)) Object.assign(combinedQuery, templatedBody);
      finalUrl = appendQueryParams(finalUrl, combinedQuery);
    } else {
      finalUrl = appendQueryParams(finalUrl, templatedQuery);
      if (templatedBody !== undefined) {
        requestBody = typeof templatedBody === "string" ? templatedBody : JSON.stringify(templatedBody);
      }
    }

    const auth = mergeAuth(config, api);
    const extraHeaders = await resolveApiHeaders(api.headers, values);
    const headers = await buildRequestHeaders(auth, extraHeaders);
    if (!bodyless && requestBody !== undefined && !hasHeader(headers, "content-type")) {
      headers["Content-Type"] = "application/json";
    }
    const credentials = api.credentials ?? authCredentials(auth);

    const abort = createTimeoutSignal(signal, timeoutMs);
    try {
      let response: Response;
      try {
        response = await fetch(finalUrl, {
          method,
          headers,
          ...(requestBody !== undefined && !bodyless ? { body: requestBody } : {}),
          credentials,
          signal: abort.signal,
        });
      } catch (error) {
        throw mapRequestError(error, abort, timeoutMs);
      }

      const contentType = (response.headers.get("content-type") || "").toLowerCase();
      if (!response.ok) {
        const text = await response.text();
        const parsed = parseResponseText(text, contentType);
        const reason =
          extractErrorMessage(parsed, text) || `API request failed with status ${response.status}`;
        throw new ChatHttpError(response.status, reason);
      }

      if (contentType.includes("text/event-stream") && !bodyless) {
        let answer: string;
        try {
          answer = await consumeSseResponse(response, handlers);
        } catch (error) {
          throw mapRequestError(error, abort, timeoutMs);
        }
        return finalizeResponse(
          { message: answer, conversationId: request.conversationId ?? null, metadata: {} },
          request,
          handlers,
          answer
        );
      }

      let text: string;
      try {
        text = await response.text();
      } catch (error) {
        throw mapRequestError(error, abort, timeoutMs);
      }
      const parsed = parseResponseText(text, contentType);
      const context: ApiRequestContext = {
        message,
        conversationId: request.conversationId,
        history: request.messages,
        messages: request.uiMessages,
        metadata: request.metadata,
        botId,
        request,
        signal: signal ?? abort.signal,
      };
      const mapped = api.mapResponse ? await api.mapResponse(parsed, context) : parsed;
      return finalizeResponse(normalizeApiResponse(mapped), request, handlers, "");
    } finally {
      abort.cleanup();
    }
  };
}

function createApiHandlerStreamChat(config: ResolvedChatbotConfig): ChatAdapter["streamChat"] {
  return async (request, handlers, signal) => {
    const handler: ApiHandler = config.apiHandler as ApiHandler;
    if (typeof handler !== "function") {
      throw new Error("apiHandler must be a function.");
    }
    const message = lastUserMessageText(request);
    const controller = new AbortController();
    const combinedSignal = signal ?? controller.signal;
    let streamed = "";
    const wrappedHandlers: StreamHandlers = {
      ...handlers,
      onToken: (text) => {
        streamed += text;
        handlers.onToken(text);
      },
    };
    const context: ApiHandlerContext = {
      message,
      history: request.messages,
      messages: request.uiMessages,
      conversationId: request.conversationId,
      metadata: request.metadata,
      botId: config.botId ?? config.id,
      request,
      signal: combinedSignal,
      handlers: wrappedHandlers,
    };
    const raw = await handler(message, context);
    return finalizeResponse(normalizeApiResponse(raw), request, handlers, streamed);
  };
}

/**
 * Create the chat stream handler for the higher-level integration modes:
 * `apiHandler` (custom function) and `apiConfig` (declarative HTTP request).
 * Both flow through the same response normalization.
 */
export function createFlexibleStreamChat(config: ResolvedChatbotConfig): ChatAdapter["streamChat"] | null {
  if (config.apiHandler) return createApiHandlerStreamChat(config);
  if (config.apiConfig) return createApiConfigStreamChat(config);
  return null;
}
