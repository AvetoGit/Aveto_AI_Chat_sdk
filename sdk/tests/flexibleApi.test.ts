import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAdapter } from "../src/adapters/resolve";
import { normalizeApiResponse, resolveApiTemplate } from "../src/adapters/flexible";
import { resolveConfig } from "../src/config/resolve";
import { ChatHttpError, createMessage, streamChat } from "../src/services/chatbot.service";
import type { ChatRequest, ChatbotApiResponse, StreamHandlers } from "../src/adapters/types";

function collectHandlers() {
  const tokens: string[] = [];
  const responses: ChatbotApiResponse[] = [];
  const handlers: StreamHandlers = {
    onToken: (token) => tokens.push(token),
    onResponse: (response) => responses.push(response),
  };
  return { handlers, tokens, responses };
}

const request: ChatRequest = {
  messages: [
    { role: "user", content: "Hello" },
    { role: "assistant", content: "Hi!" },
    { role: "user", content: "Find a course" },
  ],
  uiMessages: [],
  userMessage: createMessage("user", "Find a course"),
  conversationId: "conv-1",
  metadata: { page_url: "https://example.com/page" },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("common API response normalization", () => {
  it("normalizes the standard shape and common aliases", () => {
    expect(
      normalizeApiResponse({
        message: "Answer",
        conversationId: "conv-2",
        metadata: { source: "test" },
      })
    ).toEqual({ message: "Answer", conversationId: "conv-2", metadata: { source: "test" } });

    expect(normalizeApiResponse({ reply: "Replied", session_id: "s-1" })).toEqual({
      message: "Replied",
      conversationId: "s-1",
      metadata: {},
    });
    expect(normalizeApiResponse({ answer: "A", conversation_id: 42 })).toMatchObject({
      message: "A",
      conversationId: "42",
    });
    expect(normalizeApiResponse({ content: "C" }).message).toBe("C");
    expect(normalizeApiResponse({ output_text: "ignored" }).message).toBe("");
    expect(normalizeApiResponse("Plain string")).toEqual({
      message: "Plain string",
      conversationId: null,
      metadata: {},
    });
    expect(normalizeApiResponse({ message: { content: "Nested" } }).message).toBe("Nested");
    expect(
      normalizeApiResponse({ choices: [{ message: { content: "OpenAI style" } }] }).message
    ).toBe("OpenAI style");
  });

  it("resolves template placeholders and URLs", () => {
    const values = {
      message: "find courses",
      conversationId: "conv-1",
      metadata: { page_url: "https://example.com/a?x=1" },
      history: [{ role: "user", content: "Hello" }],
    };
    expect(
      resolveApiTemplate(
        {
          message: "{{message}}",
          conversationId: "{{conversationId}}",
          page: "{{metadata.page_url}}",
          nested: { history: "{{history}}" },
        },
        values
      )
    ).toEqual({
      message: "find courses",
      conversationId: "conv-1",
      page: "https://example.com/a?x=1",
      nested: { history: [{ role: "user", content: "Hello" }] },
    });
    expect(resolveApiTemplate("{{metadata.page_url}}", values, { encode: true })).toBe(
      encodeURIComponent("https://example.com/a?x=1")
    );
    expect(resolveApiTemplate("Hi {{message}}!", values)).toBe("Hi find courses!");
    expect(resolveApiTemplate("{{missing}}", values)).toBe("");
  });
});

describe("Approach 1: declarative apiConfig", () => {
  it("executes a templated POST request and normalizes the response", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ message: "Course found", conversationId: "conv-2", metadata: { trace: 7 } })
    );
    vi.stubGlobal("fetch", fetchMock);

    const adapter = resolveAdapter(
      resolveConfig({
        botId: "bot-9",
        apiConfig: {
          url: "https://api.example.com/bots/{{botId}}/chat",
          method: "post",
          headers: {
            "X-Conversation": "{{conversationId}}",
            "X-Custom": "value",
          },
          body: {
            message: "{{message}}",
            conversationId: "{{conversationId}}",
            page: "{{metadata.page_url}}",
            history: "{{history}}",
            exactMessage: { text: "{{message}}" },
          },
          auth: { token: "token-1", scheme: "Bearer" },
        },
        features: { sessions: true },
      })
    );
    const { handlers, tokens, responses } = collectHandlers();

    await expect(adapter.streamChat(request, handlers)).resolves.toBe("Course found");
    expect(tokens).toEqual(["Course found"]);
    expect(responses).toEqual([
      { message: "Course found", conversationId: "conv-2", metadata: { trace: 7 } },
    ]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.example.com/bots/bot-9/chat");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      "X-Conversation": "conv-1",
      "X-Custom": "value",
      Authorization: "Bearer token-1",
      "Content-Type": "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      message: "Find a course",
      conversationId: "conv-1",
      page: "https://example.com/page",
      history: request.messages,
      exactMessage: { text: "Find a course" },
    });
    expect(init.credentials).toBe("same-origin");
  });

  it("uses a default body and supports same-origin proxy paths", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ reply: "Proxied" }));
    vi.stubGlobal("fetch", fetchMock);

    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: { url: "/api/chat-proxy" },
        auth: { getToken: async () => "dynamic-token" },
      })
    );
    const { handlers } = collectHandlers();
    await expect(adapter.streamChat(request, handlers)).resolves.toBe("Proxied");

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/chat-proxy");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer dynamic-token" });
    expect(JSON.parse(String(init.body))).toEqual({
      message: "Find a course",
      messages: request.messages,
      conversationId: "conv-1",
      metadata: request.metadata,
    });
  });

  it("streams text/event-stream responses through the shared SSE protocol", async () => {
    const sse = [
      'data: {"type":"status","text":"Looking that up"}',
      "",
      'data: {"type":"token","text":"Hello"}',
      "",
      'data: {"type":"token","text":" world"}',
      "",
      'data: {"type":"suggestions","items":["Next topic"]}',
      "",
      'data: {"type":"done"}',
      "",
      "",
    ].join("\n");
    const encoder = new TextEncoder();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode(sse));
                controller.close();
              },
            }),
            {
              status: 200,
              headers: { "content-type": "text/event-stream; charset=utf-8" },
            }
          )
      )
    );
    const statuses: string[] = [];
    const suggestions: string[][] = [];
    const { handlers, tokens, responses } = collectHandlers();
    handlers.onStatus = (text) => statuses.push(text);
    handlers.onSuggestions = (items) => suggestions.push(items);

    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: {
          url: "/api/chat-bot",
          body: { messages: "{{messages}}" },
        },
      })
    );
    await expect(adapter.streamChat(request, handlers)).resolves.toBe("Hello world");
    expect(tokens).toEqual(["Hello", " world"]);
    expect(statuses).toEqual(["Looking that up"]);
    expect(suggestions).toEqual([["Next topic"]]);
    expect(responses).toEqual([
      { message: "Hello world", conversationId: "conv-1", metadata: {} },
    ]);
  });

  it("rejects empty SSE responses and surfaces protocol errors", async () => {
    const sse = 'data: {"type":"error","message":"Model unavailable"}\n\n';
    const encoder = new TextEncoder();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode(sse));
                controller.close();
              },
            }),
            { status: 200, headers: { "content-type": "text/event-stream" } }
          )
      )
    );
    const adapter = resolveAdapter(
      resolveConfig({ apiConfig: { url: "/api/chat-bot" } })
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toThrow(
      "Model unavailable"
    );
  });

  it("converts body and query to query parameters for GET requests", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ answer: "From GET" }));
    vi.stubGlobal("fetch", fetchMock);

    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: {
          url: "https://api.example.com/chat?existing=1",
          method: "GET",
          query: { extra: "{{message}}", tags: ["a", "b"] },
          body: { message: "{{message}}", conversationId: "{{conversationId}}" },
        },
      })
    );
    const { handlers, tokens } = collectHandlers();
    await expect(adapter.streamChat(request, handlers)).resolves.toBe("From GET");
    expect(tokens).toEqual(["From GET"]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.searchParams.get("existing")).toBe("1");
    expect(parsed.searchParams.get("extra")).toBe("Find a course");
    expect(parsed.searchParams.getAll("tags")).toEqual(["a", "b"]);
    expect(parsed.searchParams.get("message")).toBe("Find a course");
    expect(parsed.searchParams.get("conversationId")).toBe("conv-1");
    expect(init.body).toBeUndefined();
    expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
  });

  it("supports async header functions, auth overrides, credentials, and response mapping", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ bot: { text: "Mapped reply" }, session: "conv-mapped", meta: { ok: true } })
    );
    vi.stubGlobal("fetch", fetchMock);

    const mapResponse = vi.fn((data: unknown, context: { message: string; botId: string }) => {
      expect(context.message).toBe("Find a course");
      expect(context.botId).toBe("bot-1");
      const raw = data as { bot: { text: string }; session: string; meta: Record<string, unknown> };
      return {
        message: raw.bot.text,
        conversation_id: raw.session,
        metadata: raw.meta,
      };
    });
    const adapter = resolveAdapter(
      resolveConfig({
        botId: "bot-1",
        auth: { token: "widget-token", header: "X-Widget-Token", scheme: "" },
        apiConfig: {
          url: "https://api.example.com/chat",
          headers: async () => ({ "X-Async": "yes" }),
          auth: { token: "api-token" },
          credentials: "include",
          mapResponse,
        },
      })
    );
    const { handlers, responses } = collectHandlers();
    await expect(adapter.streamChat(request, handlers)).resolves.toBe("Mapped reply");
    expect(mapResponse).toHaveBeenCalledTimes(1);
    expect(responses[0]).toEqual({
      message: "Mapped reply",
      conversationId: "conv-mapped",
      metadata: { ok: true },
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.headers).toMatchObject({
      "X-Async": "yes",
      "X-Widget-Token": "api-token",
      "Content-Type": "application/json",
    });
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(init.credentials).toBe("include");
  });

  it("throws ChatHttpError with the API error message for non-OK responses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "Invalid bot" }, 502)));
    const adapter = resolveAdapter(
      resolveConfig({ apiConfig: { url: "https://api.example.com/chat" } })
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toMatchObject({
      name: "ChatHttpError",
      status: 502,
      message: "Invalid bot",
    });
  });

  it("times out slow requests", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener("abort", () => {
              const error = new Error("aborted");
              error.name = "AbortError";
              reject(error);
            });
          })
      )
    );
    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: { url: "https://api.example.com/chat", timeoutMs: 10 },
      })
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toThrow(
      "timed out after 10ms"
    );
  });

  it("reports network/CORS failures with a helpful message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      })
    );
    const adapter = resolveAdapter(
      resolveConfig({ apiConfig: { url: "https://api.example.com/chat" } })
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toThrow(
      "CORS configuration"
    );
  });

  it("validates URL, method and timeout configuration", async () => {
    const cases = [
      { url: "" },
      { url: "https://api.example.com/chat with spaces" },
      { url: "javascript:alert(1)" },
      { url: "//evil.example.com/chat" },
      { url: "api/chat" },
      { url: "https://user:pass@api.example.com/chat" },
      { url: "https://api.example.com/chat#frag" },
      { url: "https://api.example.com/chat", method: "TRACE" },
      { url: "https://api.example.com/chat", timeoutMs: 0 },
      { url: "https://api.example.com/chat", timeoutMs: Number.NaN },
    ];
    for (const apiConfig of cases) {
      const adapter = resolveAdapter(
        resolveConfig({ apiConfig: apiConfig as { url: string; method?: string; timeoutMs?: number } })
      );
      await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toThrow();
    }
  });
});

describe("Approach 2: custom apiHandler", () => {
  it("invokes the handler with message and context and normalizes its return value", async () => {
    const apiHandler = vi.fn(async (message, context) => {
      expect(message).toBe("Find a course");
      expect(context.message).toBe("Find a course");
      expect(context.botId).toBe("bot-2");
      expect(context.history).toEqual(request.messages);
      expect(context.conversationId).toBe("conv-1");
      expect(context.metadata).toEqual(request.metadata);
      expect(context.signal).toBeInstanceOf(AbortSignal);
      return { reply: "Handled", conversationId: "conv-handled", metadata: { ok: true } };
    });
    const adapter = resolveAdapter(resolveConfig({ botId: "bot-2", apiHandler }));
    const { handlers, tokens, responses } = collectHandlers();
    const controller = new AbortController();
    await expect(adapter.streamChat(request, handlers, controller.signal)).resolves.toBe(
      "Handled"
    );
    expect(tokens).toEqual(["Handled"]);
    expect(responses).toEqual([
      { message: "Handled", conversationId: "conv-handled", metadata: { ok: true } },
    ]);
    expect(apiHandler).toHaveBeenCalledTimes(1);
  });

  it("supports fluent JS handlers returning strings", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiHandler: async (message, context) => {
          const response = await Promise.resolve(`Echo: ${message}`);
          return response;
        },
      })
    );
    const { handlers, tokens } = collectHandlers();
    await expect(adapter.streamChat(request, handlers)).resolves.toBe("Echo: Find a course");
    expect(tokens).toEqual(["Echo: Find a course"]);
  });

  it("supports streaming through context.handlers without duplicating tokens", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiHandler: async (_message, context) => {
          context.handlers.onToken("Hel");
          context.handlers.onToken("lo");
          return undefined;
        },
      })
    );
    const first = collectHandlers();
    await expect(adapter.streamChat(request, first.handlers)).resolves.toBe("Hello");
    expect(first.tokens).toEqual(["Hel", "lo"]);

    const adapterBoth = resolveAdapter(
      resolveConfig({
        apiHandler: async (_message, context) => {
          context.handlers.onToken("Hello");
          return { message: "Hello", conversationId: "conv-stream" };
        },
      })
    );
    const second = collectHandlers();
    await expect(adapterBoth.streamChat(request, second.handlers)).resolves.toBe("Hello");
    expect(second.tokens).toEqual(["Hello"]);
    expect(second.responses[0].conversationId).toBe("conv-stream");
  });

  it("rejects empty responses and propagates handler errors", async () => {
    const empty = resolveAdapter(
      resolveConfig({ apiHandler: async () => ({ message: "   " }) })
    );
    await expect(empty.streamChat(request, collectHandlers().handlers)).rejects.toThrow(
      "Empty response from assistant"
    );

    const failing = resolveAdapter(
      resolveConfig({
        apiHandler: async () => {
          throw new Error("Custom failure");
        },
      })
    );
    await expect(failing.streamChat(request, collectHandlers().handlers)).rejects.toThrow(
      "Custom failure"
    );
  });

  it("works through the shared streamChat service and emits response metadata", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiHandler: async () => ({ message: "Service handled", conversationId: "conv-service" }),
      })
    );
    const { handlers, tokens, responses } = collectHandlers();
    const answer = await streamChat(adapter, [createMessage("user", "Hi")], handlers);
    expect(answer).toBe("Service handled");
    expect(tokens).toEqual(["Service handled"]);
    expect(responses[0].conversationId).toBe("conv-service");
  });
});

describe("integration precedence and backward compatibility", () => {
  it("prefers apiHandler over apiConfig, onMessage and adapter.streamChat", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ message: "fetch" }));
    vi.stubGlobal("fetch", fetchMock);
    const onMessage = vi.fn(async () => "onMessage");
    const adapterStream = vi.fn(async () => "adapter");
    const apiHandler = vi.fn(async () => "apiHandler");
    const adapter = resolveAdapter(
      resolveConfig({
        apiHandler,
        apiConfig: { url: "https://api.example.com/chat" },
        onMessage,
        adapter: { streamChat: adapterStream },
      })
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).resolves.toBe(
      "apiHandler"
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onMessage).not.toHaveBeenCalled();
    expect(adapterStream).not.toHaveBeenCalled();
  });

  it("prefers apiConfig over onMessage and adapter.streamChat", async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ message: "from apiConfig" }));
    vi.stubGlobal("fetch", fetchMock);
    const onMessage = vi.fn(async () => "onMessage");
    const adapterStream = vi.fn(async () => "adapter");
    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: { url: "https://api.example.com/chat" },
        onMessage,
        adapter: { streamChat: adapterStream },
      })
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).resolves.toBe(
      "from apiConfig"
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onMessage).not.toHaveBeenCalled();
    expect(adapterStream).not.toHaveBeenCalled();
  });

  it("auto-disables built-in sessions for api integrations unless explicitly enabled", () => {
    const apiConfig = resolveConfig({ apiConfig: { url: "/api/chat" } });
    expect(apiConfig.features.sessions).toBe(false);
    const apiHandler = resolveConfig({ apiHandler: async () => "ok" });
    expect(apiHandler.features.sessions).toBe(false);
    const explicit = resolveConfig({
      apiConfig: { url: "/api/chat" },
      features: { sessions: true },
    });
    expect(explicit.features.sessions).toBe(true);
  });

  it("keeps existing REST and onMessage behavior unchanged", async () => {
    const onMessage = resolveAdapter(resolveConfig({ onMessage: async () => "legacy" }));
    await expect(onMessage.streamChat(request, collectHandlers().handlers)).resolves.toBe(
      "legacy"
    );

    const rest = resolveAdapter(resolveConfig({}));
    expect(typeof rest.createSession).toBe("function");
    expect(typeof rest.restoreSession).toBe("function");
    expect(typeof rest.submitLead).toBe("function");
  });
});
