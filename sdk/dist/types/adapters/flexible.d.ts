import type { ResolvedChatbotConfig } from "../config/types";
import type { ChatAdapter, ChatbotApiResponse } from "./types";
export declare const DEFAULT_API_TIMEOUT_MS = 30000;
type TemplateValues = Record<string, unknown>;
/** Replace `{{path}}` placeholders recursively in strings, arrays and plain objects. */
export declare function resolveApiTemplate(value: unknown, values: TemplateValues, options?: {
    encode?: boolean;
}): unknown;
/**
 * Normalize a custom API response into the common chatbot response shape.
 * Supports `{ message, conversationId, metadata }`, common text keys and a
 * plain string response; also reads `conversation_id`/`session_id` aliases.
 */
export declare function normalizeApiResponse(raw: unknown): ChatbotApiResponse;
/**
 * Create the chat stream handler for the higher-level integration modes:
 * `apiHandler` (custom function) and `apiConfig` (declarative HTTP request).
 * Both flow through the same response normalization.
 */
export declare function createFlexibleStreamChat(config: ResolvedChatbotConfig): ChatAdapter["streamChat"] | null;
export {};
