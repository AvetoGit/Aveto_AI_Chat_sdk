import type { AuthConfig } from "../config/types";
import type { ClarifyPrompt, ConsentPrompt, CourseItem, LearningPath, PathStep } from "../services/parseSuggestions";
/** Common normalized chatbot response returned by all API integration modes. */
export interface ChatbotApiResponse {
    /** Assistant reply text. */
    message: string;
    /** Conversation id returned by the API, when the API manages conversations. */
    conversationId: string | null;
    /** Arbitrary response metadata (never rendered directly by the widget). */
    metadata: Record<string, unknown>;
}
/** Context passed to a built-in API config mapper. */
export interface ApiRequestContext {
    /** Latest visitor message. */
    message: string;
    /** Conversation id sent with the request, if any. */
    conversationId?: string | null;
    /** Conversation turns sent to the API. */
    history: ChatTurn[];
    /** Full UI message list. */
    messages: ChatMessage[];
    metadata?: unknown;
    botId: string;
    request: ChatRequest;
    signal: AbortSignal;
}
export type ApiHeaders = Record<string, string> | (() => Record<string, string> | Promise<Record<string, string>>);
/**
 * Declarative HTTP API configuration (Approach 1). Supports any JSON HTTP API
 * that allows browser requests (or a same-origin backend proxy). Never put
 * permanent secrets in this object.
 */
export interface ApiConfig {
    /** API URL. Absolute http(s) URL or same-origin path starting with `/`. */
    url: string;
    /** HTTP method (default `POST`). Supports GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS. */
    method?: string;
    /** Custom request headers. Values are template-resolved. */
    headers?: ApiHeaders;
    /** Auth configuration; falls back to the widget-level `auth` config. */
    auth?: AuthConfig;
    /**
     * Dynamic request body. Strings support `{{message}}`, `{{conversationId}}`,
     * `{{history}}`, `{{messages}}`, `{{metadata}}`, `{{botId}}` and dotted paths
     * such as `{{metadata.page_url}}`.
     */
    body?: unknown;
    /** Extra query parameters appended to the URL (also template-resolved). */
    query?: unknown;
    /** Per-request timeout in milliseconds (default 30000). */
    timeoutMs?: number;
    /** `fetch` credentials mode; overrides auth/config credentials. */
    credentials?: RequestCredentials;
    /** Map a raw API response into the common `ChatbotApiResponse` shape (or any normalized shape). */
    mapResponse?: (data: unknown, context: ApiRequestContext) => unknown | Promise<unknown>;
}
/** Context passed as the second argument to an `apiHandler`. */
export interface ApiHandlerContext {
    message: string;
    history: ChatTurn[];
    messages: ChatMessage[];
    conversationId?: string | null;
    metadata?: unknown;
    botId: string;
    request: ChatRequest;
    signal: AbortSignal;
    handlers: StreamHandlers;
}
/**
 * Custom async API handler (Approach 2). Return a string, a common response
 * object `{ message, conversationId?, metadata? }` (or another supported shape),
 * or stream through `context.handlers.onToken`.
 */
export type ApiHandler = (message: string, context: ApiHandlerContext) => unknown | Promise<unknown>;
export type ChatRole = "user" | "assistant";
export interface ChatMessage {
    id: string;
    role: ChatRole;
    content: string;
    timestamp: Date;
    courses?: CourseItem[];
    /** Clickable follow-up questions for this assistant reply. */
    suggestions?: string[];
    /** Selectable clarifying question with options (+ type-your-own in the UI). */
    clarify?: ClarifyPrompt;
    /** True after the visitor answered or skipped this clarify prompt. */
    clarifyAnswered?: boolean;
    /** The answer they chose/typed for this clarify prompt. */
    clarifyAnswer?: string;
    /** Selectable yes/no before opening the contact form. */
    consent?: ConsentPrompt;
    /** True after the visitor chose Yes or No. */
    consentAnswered?: boolean;
    /** The choice they tapped. */
    consentAnswer?: string;
    /** Stepped learning path card. */
    path?: LearningPath;
}
export interface HistoryCourse {
    name: string;
    url?: string | null;
    blurb?: string;
}
/** One turn in the payload sent to the backend. */
export interface ChatTurn {
    role: ChatRole;
    content: string;
    client_message_id?: string;
    courses?: HistoryCourse[];
}
/** Normalized request handed to `ChatAdapter.streamChat`. */
export interface ChatRequest {
    /** Visible conversation trimmed and formatted for the backend. */
    messages: ChatTurn[];
    /** Full UI message list, available to custom adapters. */
    uiMessages: ChatMessage[];
    /** The visitor message that triggered this request. */
    userMessage?: ChatMessage;
    conversationId?: string | null;
    metadata?: unknown;
}
export interface StreamHandlers {
    /** Progress text from the backend, e.g. "Looking that up..." */
    onStatus?: (text: string) => void;
    /** Called for every chunk of the answer as it is generated. */
    onToken: (text: string) => void;
    /** Structured follow-up suggestions emitted after the answer finishes. */
    onSuggestions?: (items: string[]) => void;
    /** Structured clarifying question emitted after the answer finishes. */
    onClarify?: (clarify: ClarifyPrompt) => void;
    /** Structured yes/no for opening the contact form. */
    onConsent?: (consent: ConsentPrompt) => void;
    /** Structured learning path emitted after the answer finishes. */
    onPath?: (path: LearningPath) => void;
    /** Structured course cards emitted after the answer finishes. */
    onCourses?: (courses: CourseItem[]) => void;
    /** Signal to show the lead capture form. */
    onShowLeadForm?: () => void;
    /** Receives the normalized common response from custom API integrations. */
    onResponse?: (response: ChatbotApiResponse) => void;
}
export interface LeadPayload {
    fullname: string;
    email: string;
    organization?: string;
    phone_number?: string;
    chat_summary?: string;
    /** Links the lead to its chat session when the session cookie proves ownership. */
    conversation_id?: string;
    consent: boolean;
}
export interface LeadResponse {
    saved: boolean;
    message?: string;
}
export interface FeedbackPayload {
    conversation_id: string;
    message_sequence?: number;
    helpful: boolean;
    comment?: string;
}
export interface AnalyticsEventPayload {
    event_name: string;
    params?: Record<string, string | number | boolean>;
    conversation_id?: string;
    visitor_id?: string;
    page_url?: string;
    referrer?: string;
}
export interface LinkClickPayload {
    conversation_id: string;
    url: string;
    label?: string;
    source: "course" | "path" | "recommendation" | "answer" | string;
    page_path?: string;
    message_sequence?: number;
}
/** Context passed to a custom `onMessage` callback. */
export interface MessageHandlerContext {
    /** Text of the latest visitor message. */
    message: string;
    /** Conversation turns that would be sent to the default backend. */
    history: ChatTurn[];
    /** Full UI message list. */
    messages: ChatMessage[];
    conversationId?: string | null;
    metadata?: unknown;
    signal: AbortSignal;
    /** Handlers a streaming callback can call to emit tokens and structured UI. */
    handlers: StreamHandlers;
}
export type MessageHandlerResult = string | void | Promise<string | void>;
/** Convenience custom message handler (call `context.handlers.onToken` to stream, or return a string). */
export type MessageHandler = (context: MessageHandlerContext) => MessageHandlerResult;
/**
 * Backend adapter contract. Every method is optional except `streamChat`, so a
 * custom backend only implements what it needs.
 */
export interface ChatAdapter {
    streamChat(request: ChatRequest, handlers: StreamHandlers, signal?: AbortSignal): Promise<string>;
    createSession?(metadata?: unknown): Promise<string | null>;
    restoreSession?(conversationId: string): Promise<boolean>;
    endSession?(conversationId: string): Promise<void>;
    submitLead?(data: LeadPayload): Promise<LeadResponse>;
    submitFeedback?(data: FeedbackPayload): Promise<boolean>;
    trackEvent?(event: AnalyticsEventPayload): void;
    trackLinkClick?(payload: LinkClickPayload): void;
}
export type ChatAdapterPartial = Partial<ChatAdapter>;
export interface ResolvedAdapter extends ChatAdapter {
}
export type NormalizedStreamEvent = {
    type: "status";
    text: string;
} | {
    type: "token";
    text: string;
} | {
    type: "suggestions";
    items: string[];
} | {
    type: "clarify";
    question: string;
    options: string[];
    binary?: boolean;
} | {
    type: "consent";
    question: string;
    yes: string;
    no: string;
} | {
    type: "path";
    title: string;
    summary?: string;
    steps: PathStep[];
    alts?: PathStep[];
} | {
    type: "courses";
    items: CourseItem[];
} | {
    type: "done";
} | {
    type: "show_lead_form";
} | {
    type: "error";
    message?: string;
};
/**
 * Request/response mapping hooks for the built-in REST adapter.
 * Use `parseEvent` to translate a custom SSE `data:` payload into normalized
 * widget events; return `null` to ignore an event.
 */
export interface RestMapping {
    /** Build the JSON body posted to the chat endpoint. Defaults to `{ messages, conversation_id?, metadata? }`. */
    buildRequestBody?: (request: ChatRequest) => unknown;
    /** Parse one SSE `data:` payload. Defaults to the built-in event protocol. */
    parseEvent?: (data: string) => NormalizedStreamEvent | NormalizedStreamEvent[] | null;
    /**
     * Parse a non-SSE JSON response body. Return text, normalized events, or `null`
     * to fall back to the built-in shape detection (`content`/`reply`/`answer`/`text`/`message`).
     */
    parseResponse?: (data: unknown) => string | NormalizedStreamEvent[] | null;
}
