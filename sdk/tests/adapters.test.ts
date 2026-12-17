import { describe, expect, it, vi } from "vitest";
import { resolveAdapter } from "../src/adapters/resolve";
import { resolveConfig } from "../src/config/resolve";
import {
  buildHistory,
  createMessage,
  storedMessageSequence,
  streamChat,
} from "../src/services/chatbot.service";
import type { ChatMessage, ChatRequest, StreamHandlers } from "../src/adapters/types";

function handlers(): { handlers: StreamHandlers; tokens: string[] } {
  const tokens: string[] = [];
  return { handlers: { onToken: (t) => tokens.push(t) }, tokens };
}

const request: ChatRequest = {
  messages: [{ role: "user", content: "Hi" }],
  uiMessages: [],
  userMessage: createMessage("user", "Hi"),
  conversationId: "conv-1",
  metadata: { page_url: "https://example.com" },
};

describe("adapter resolution and customization", () => {
  it("wraps onMessage callbacks as a streaming adapter", async () => {
    const onMessage = vi.fn(async (context) => {
      expect(context.message).toBe("Hi");
      expect(context.history).toEqual(request.messages);
      expect(context.messages).toBe(request.uiMessages);
      expect(context.conversationId).toBe("conv-1");
      expect(context.metadata).toEqual(request.metadata);
      expect(context.signal).toBeInstanceOf(AbortSignal);
      context.handlers.onToken("Streamed ");
      context.handlers.onToken("answer");
      return undefined;
    });
    const adapter = resolveAdapter(resolveConfig({ onMessage }));
    const { handlers: h, tokens } = handlers();
    await expect(adapter.streamChat(request, h)).resolves.toBe("Streamed answer");
    expect(tokens).toEqual(["Streamed ", "answer"]);
    expect(onMessage).toHaveBeenCalledTimes(1);
  });

  it("emits a returned string when the handler does not stream and avoids duplicates", async () => {
    const returning = resolveAdapter(
      resolveConfig({ onMessage: async () => "Returned answer" })
    );
    const first = handlers();
    await expect(returning.streamChat(request, first.handlers)).resolves.toBe("Returned answer");
    expect(first.tokens).toEqual(["Returned answer"]);

    const both = resolveAdapter(
      resolveConfig({
        onMessage: async ({ handlers: stream }) => {
          stream.onToken("Full answer");
          return "Full answer";
        },
      })
    );
    const second = handlers();
    await expect(both.streamChat(request, second.handlers)).resolves.toBe("Full answer");
    expect(second.tokens).toEqual(["Full answer"]);
  });

  it("merges partial custom adapters over REST defaults", async () => {
    const customStream = vi.fn(async () => "From custom backend");
    const submitLead = vi.fn(async () => ({ saved: true }));
    const adapter = resolveAdapter(
      resolveConfig({
        adapter: { streamChat: customStream, submitLead },
        features: { sessions: true },
      })
    );
    expect(adapter.streamChat).toBe(customStream);
    expect(adapter.submitLead).toBe(submitLead);
    expect(typeof adapter.createSession).toBe("function");
    expect(typeof adapter.restoreSession).toBe("function");
    expect(typeof adapter.endSession).toBe("function");
    expect(typeof adapter.submitFeedback).toBe("function");
    expect(typeof adapter.trackEvent).toBe("function");
    expect(typeof adapter.trackLinkClick).toBe("function");
    await expect(adapter.streamChat(request, handlers().handlers)).resolves.toBe(
      "From custom backend"
    );
  });

  it("prefers onMessage over adapter.streamChat", async () => {
    const adapterStream = vi.fn(async () => "adapter");
    const onMessage = vi.fn(async () => "callback");
    const adapter = resolveAdapter(
      resolveConfig({ adapter: { streamChat: adapterStream }, onMessage })
    );
    const { handlers: h, tokens } = handlers();
    await expect(adapter.streamChat(request, h)).resolves.toBe("callback");
    expect(adapterStream).not.toHaveBeenCalled();
    expect(tokens).toEqual(["callback"]);
  });

  it("delivers a complete non-streaming custom answer through onToken", async () => {
    const adapter = resolveAdapter(
      resolveConfig({ onMessage: async () => "Complete answer" })
    );
    const tokens: string[] = [];
    const user = createMessage("user", "Hello");
    const answer = await streamChat(adapter, [user], {
      onToken: (token) => tokens.push(token),
    });
    expect(answer).toBe("Complete answer");
    expect(tokens).toEqual(["Complete answer"]);
  });

  it("forwards AbortSignal and handler metadata through custom adapters", async () => {
    const seen: { signal?: AbortSignal; conversationId?: string | null } = {};
    const adapter = resolveAdapter(
      resolveConfig({
        adapter: {
          streamChat: async (req, streamHandlers, signal) => {
            seen.signal = signal;
            seen.conversationId = req.conversationId;
            streamHandlers.onToken("ok");
            return "ok";
          },
        },
      })
    );
    const controller = new AbortController();
    await streamChat(adapter, [createMessage("user", "Test")], handlers().handlers, controller.signal, {
      conversationId: "c-9",
      maxHistoryMessages: 5,
      maxContentLength: 100,
    });
    expect(seen.signal).toBe(controller.signal);
    expect(seen.conversationId).toBe("c-9");
  });
});

describe("history building", () => {
  const messages: ChatMessage[] = [
    { id: "greeting", role: "assistant", content: "Welcome", timestamp: new Date() },
    { id: "empty", role: "user", content: "   ", timestamp: new Date() },
    { id: "u1", role: "user", content: "Find a course", timestamp: new Date() },
    {
      id: "a1",
      role: "assistant",
      content: "Try these",
      timestamp: new Date(),
      courses: [
        { name: "Course A", url: "https://www.managementconcepts.com/course/a", blurb: "A" },
        { name: "  ", url: "https://www.managementconcepts.com/course/blank" },
      ],
      path: {
        title: "Path",
        steps: [{ name: "Step 1", url: "https://www.managementconcepts.com/course/s1", blurb: "first" }],
        alts: [{ name: "Alt 1", url: null }],
      },
    },
    { id: "u2", role: "user", content: "Thanks", timestamp: new Date() },
  ];

  it("drops the client-only greeting and empty turns, and includes structured courses", () => {
    const history = buildHistory(messages);
    expect(history.map((turn) => turn.role)).toEqual(["user", "assistant", "user"]);
    expect(history[0]).toEqual({
      role: "user",
      content: "Find a course",
      client_message_id: "u1",
    });
    expect(history[1].courses).toEqual([
      { name: "Course A", url: "https://www.managementconcepts.com/course/a", blurb: "A" },
      { name: "Step 1", url: "https://www.managementconcepts.com/course/s1", blurb: "first" },
      { name: "Alt 1" },
    ]);
    expect(history[1].client_message_id).toBeUndefined();
    expect(history[2].client_message_id).toBe("u2");
  });

  it("limits history turns and content length while starting with a user turn", () => {
    const trimmed = buildHistory(
      [
        { id: "u1", role: "user", content: "one", timestamp: new Date() },
        { id: "a1", role: "assistant", content: "two", timestamp: new Date() },
        { id: "u2", role: "user", content: "x".repeat(20), timestamp: new Date() },
      ],
      2,
      5
    );
    expect(trimmed).toHaveLength(1);
    expect(trimmed[0]).toMatchObject({ role: "user", content: "xxxxx" });
  });

  it("computes stored message sequence numbers consistent with history", () => {
    expect(storedMessageSequence(messages, messages[0])).toBeUndefined();
    expect(storedMessageSequence(messages, messages[1])).toBeUndefined();
    expect(storedMessageSequence(messages, messages[2])).toBe(1);
    expect(storedMessageSequence(messages, messages[3])).toBe(2);
    expect(storedMessageSequence(messages, messages[4])).toBe(3);
  });
});
