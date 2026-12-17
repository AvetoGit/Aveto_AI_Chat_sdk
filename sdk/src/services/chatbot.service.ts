import type {
  ChatAdapter,
  ChatMessage,
  ChatRequest,
  ChatTurn,
  FeedbackPayload,
  LeadPayload,
  LeadResponse,
  StreamHandlers,
} from "../adapters/types";
import type { ClarifyPrompt, ConsentPrompt, CourseItem, LearningPath } from "./parseSuggestions";
import { CHAT_ERROR_MESSAGE } from "../config/defaults";

export type {
  ChatMessage,
  ChatRole,
  ChatTurn,
  StreamHandlers,
  LeadPayload,
  LeadPayload as LeadFormData,
  LeadResponse,
  FeedbackPayload,
  AnalyticsEventPayload,
  LinkClickPayload,
} from "../adapters/types";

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
export class ChatHttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "ChatHttpError";
  }
}

function historyCourses(message: ChatMessage) {
  const items = [
    ...(message.courses || []),
    ...(message.path?.steps || []),
    ...(message.path?.alts || []),
  ];
  return items
    .filter((item) => item.name?.trim())
    .slice(0, 8)
    .map((item) => ({
      name: item.name.trim(),
      ...(item.url ? { url: item.url } : {}),
      ...(item.blurb ? { blurb: item.blurb } : {}),
    }));
}

/**
 * Builds the payload the AI service expects from the visible conversation:
 * last N turns, no empty messages, and always starting with a user turn.
 */
export function buildHistory(
  messages: ChatMessage[],
  maxMessages = 40,
  maxContentLength = 4000
): ChatTurn[] {
  const history: ChatTurn[] = messages
    .filter((m) => m.content.trim().length > 0 || (m.courses && m.courses.length > 0))
    .slice(-maxMessages)
    .map((m) => {
      const courses = m.role === "assistant" ? historyCourses(m) : [];
      return {
        role: m.role,
        content: m.content.slice(0, maxContentLength),
        ...(courses.length ? { courses } : {}),
        // Stable per message, so a retried request cannot duplicate the turn.
        ...(m.role === "user" ? { client_message_id: m.id.slice(0, 200) } : {}),
      };
    });

  // The leading assistant turn is the client-only greeting; drop it so the
  // stored transcript (and the model input) starts with a real visitor turn.
  while (history.length > 0 && history[0].role !== "user") history.shift();
  return history;
}

/**
 * The 1-based sequence number the AI service stores for a rendered message.
 * Mirrors buildHistory: empty turns are dropped and the client-only greeting
 * is not part of the stored transcript. Positions past the stored transcript
 * simply resolve to no message on the server.
 */
export function storedMessageSequence(
  messages: ChatMessage[],
  target: ChatMessage
): number | undefined {
  const conversation = messages.filter((m) => m.content.trim().length > 0);
  const position = conversation.findIndex((m) => m.id === target.id);
  if (position < 0) return undefined;
  const firstUser = conversation.findIndex((m) => m.role === "user");
  if (firstUser < 0 || position < firstUser) return undefined;
  return position - firstUser + 1;
}

/**
 * Sends the conversation through the configured adapter and streams the
 * reply. Resolves with the full answer once the stream is finished.
 */
export async function streamChat(
  adapter: ChatAdapter,
  messages: ChatMessage[],
  handlers: StreamHandlers,
  signal?: AbortSignal,
  options?: StreamOptions
): Promise<string> {
  const request: ChatRequest = {
    messages: buildHistory(messages, options?.maxHistoryMessages, options?.maxContentLength),
    uiMessages: messages,
    userMessage: [...messages].reverse().find((m) => m.role === "user"),
    conversationId: options?.conversationId,
    metadata: options?.metadata,
  };

  let streamed = "";
  const wrappedHandlers: StreamHandlers = {
    ...handlers,
    onToken: (token) => {
      streamed += token;
      handlers.onToken(token);
    },
  };

  const answer = await adapter.streamChat(request, wrappedHandlers, signal);
  const full = typeof answer === "string" && answer.trim() ? answer : streamed;
  if (!full.trim()) throw new Error("Empty response from assistant");
  // Adapters that return a complete answer without streaming still need to
  // deliver it to the UI through the token handler.
  if (!streamed) handlers.onToken(full);
  return full;
}

export function createMessage(
  role: "user" | "assistant",
  content: string,
  courses?: CourseItem[],
  suggestions?: string[],
  clarify?: ClarifyPrompt,
  path?: LearningPath,
  consent?: ConsentPrompt
): ChatMessage {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    role,
    content,
    timestamp: new Date(),
    courses,
    suggestions,
    clarify,
    path,
    consent,
  };
}
