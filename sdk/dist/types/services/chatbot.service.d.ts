import type { ChatAdapter, ChatMessage, ChatTurn, StreamHandlers } from "../adapters/types";
import type { ClarifyPrompt, ConsentPrompt, CourseItem, LearningPath } from "./parseSuggestions";
import { CHAT_ERROR_MESSAGE } from "../config/defaults";
export type { ChatMessage, ChatRole, ChatTurn, StreamHandlers, LeadPayload, LeadPayload as LeadFormData, LeadResponse, FeedbackPayload, AnalyticsEventPayload, LinkClickPayload, } from "../adapters/types";
export { CHAT_ERROR_MESSAGE };
export interface StreamOptions {
    /** Session returned by the session endpoint; without it the reply is not stored. */
    conversationId?: string | null;
    /** Attribution forwarded with the request (used when the session is created). */
    metadata?: unknown;
    /** Maximum number of history turns sent to the backend (default 40). */
    maxHistoryMessages?: number;
    /** Maximum characters per message sent to the backend (default 4000). */
    maxContentLength?: number;
}
/** HTTP-level chat failure. Lets callers react to specific statuses (e.g. 409). */
export declare class ChatHttpError extends Error {
    readonly status: number;
    constructor(status: number, message: string);
}
/**
 * Builds the payload the AI service expects from the visible conversation:
 * last N turns, no empty messages, and always starting with a user turn.
 */
export declare function buildHistory(messages: ChatMessage[], maxMessages?: number, maxContentLength?: number): ChatTurn[];
/**
 * The 1-based sequence number the AI service stores for a rendered message.
 * Mirrors buildHistory: empty turns are dropped and the client-only greeting
 * is not part of the stored transcript. Positions past the stored transcript
 * simply resolve to no message on the server.
 */
export declare function storedMessageSequence(messages: ChatMessage[], target: ChatMessage): number | undefined;
/**
 * Sends the conversation through the configured adapter and streams the
 * reply. Resolves with the full answer once the stream is finished.
 */
export declare function streamChat(adapter: ChatAdapter, messages: ChatMessage[], handlers: StreamHandlers, signal?: AbortSignal, options?: StreamOptions): Promise<string>;
export declare function createMessage(role: "user" | "assistant", content: string, courses?: CourseItem[], suggestions?: string[], clarify?: ClarifyPrompt, path?: LearningPath, consent?: ConsentPrompt): ChatMessage;
