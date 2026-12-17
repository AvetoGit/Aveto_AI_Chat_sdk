import type { ResolvedChatbotConfig } from "../config/types";
import type {
  ChatAdapter,
  ChatRequest,
  MessageHandler,
  ResolvedAdapter,
  StreamHandlers,
} from "./types";
import { createRestAdapter } from "./rest";
import { createFlexibleStreamChat } from "./flexible";

function lastUserMessageText(request: ChatRequest): string {
  if (request.userMessage?.content) return request.userMessage.content;
  for (let index = request.messages.length - 1; index >= 0; index -= 1) {
    const turn = request.messages[index];
    if (turn.role === "user") return turn.content;
  }
  return "";
}

function streamFromMessageHandler(onMessage: MessageHandler): ChatAdapter["streamChat"] {
  return async (request, handlers, signal) => {
    const controller = new AbortController();
    const combined = signal ?? controller.signal;
    let streamed = "";
    const wrappedHandlers: StreamHandlers = {
      ...handlers,
      onToken: (text) => {
        streamed += text;
        handlers.onToken(text);
      },
    };
    const result = await onMessage({
      message: lastUserMessageText(request),
      history: request.messages,
      messages: request.uiMessages,
      conversationId: request.conversationId,
      metadata: request.metadata,
      signal: combined,
      handlers: wrappedHandlers,
    });
    if (typeof result === "string" && result.length) {
      if (!streamed) wrappedHandlers.onToken(result);
      return result;
    }
    return streamed;
  };
}

/**
 * Resolve the effective adapter for a config: built-in REST defaults merged with
 * any custom adapter methods. Chat precedence: `apiHandler` > `apiConfig` >
 * `onMessage` > `adapter.streamChat` > built-in REST.
 */
export function resolveAdapter(config: ResolvedChatbotConfig): ResolvedAdapter {
  const rest = createRestAdapter({ config });
  const adapter: ResolvedAdapter = { ...rest };

  if (config.adapter) {
    for (const [key, value] of Object.entries(config.adapter)) {
      if (typeof value === "function") {
        (adapter as unknown as Record<string, unknown>)[key] = value;
      }
    }
  }
  const flexibleStreamChat = createFlexibleStreamChat(config);
  if (flexibleStreamChat) {
    adapter.streamChat = flexibleStreamChat;
  } else if (config.onMessage) {
    adapter.streamChat = streamFromMessageHandler(config.onMessage);
  }
  return adapter;
}
