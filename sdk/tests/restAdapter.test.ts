import { afterEach, describe, expect, it, vi } from "vitest";
import { createRestAdapter } from "../src/adapters/rest";
import { resolveConfig } from "../src/config/resolve";
import { ChatHttpError } from "../src/services/chatbot.service";
import type { ChatRequest, StreamHandlers } from "../src/adapters/types";

const encoder = new TextEncoder();

function fetchCall(mock: ReturnType<typeof vi.fn>, index = 0): [string, RequestInit] {
  return mock.mock.calls[index] as unknown as [string, RequestInit];
}

function streamResponse(chunks: string[], contentType = "text/event-stream") {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { "content-type": contentType } });
}

function sseBody(events: unknown[]): string {
  return events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
}

function collectHandlers() {
  const tokens: string[] = [];
  const calls: Record<string, unknown[]> = {
    status: [],
    suggestions: [],
    clarify: [],
    consent: [],
    path: [],
    courses: [],
    showLeadForm: [],
  };
  const handlers: StreamHandlers = {
    onStatus: (text) => calls.status.push(text),
    onToken: (text) => tokens.push(text),
    onSuggestions: (items) => calls.suggestions.push(items),
    onClarify: (clarify) => calls.clarify.push(clarify),
    onConsent: (consent) => calls.consent.push(consent),
    onPath: (path) => calls.path.push(path),
    onCourses: (courses) => calls.courses.push(courses),
    onShowLeadForm: () => calls.showLeadForm.push(true),
  };
  return { handlers, tokens, calls };
}

const request: ChatRequest = {
  messages: [{ role: "user", content: "Hello" }],
  uiMessages: [],
  userMessage: {
    id: "u1",
    role: "user",
    content: "Hello",
    timestamp: new Date(),
  },
  conversationId: "conv-1",
  metadata: { page_url: "https://example.com" },
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("built-in REST adapter", () => {
  it("streams SSE events, including events split across chunks", async () => {
    const body = sseBody([
      { type: "status", text: "Looking that up..." },
      { type: "token", text: "Hello " },
      { type: "token", text: "world" },
      { type: "suggestions", items: ["Next", "Another"] },
      { type: "clarify", question: "Which role?", options: ["Analyst", "Manager"] },
      { type: "consent", question: "Share details?", yes: "Yes", no: "No" },
      {
        type: "path",
        title: "Data Path",
        summary: "Start",
        steps: [{ name: "Step 1", url: "https://www.managementconcepts.com/course/1", blurb: "Go" }],
      },
      { type: "courses", items: [{ name: "Course 1", url: "https://www.managementconcepts.com/course/2", blurb: "" }] },
      { type: "show_lead_form" },
      { type: "done" },
    ]);
    const chunks = [body.slice(0, 13), body.slice(13, 101), body.slice(101, 250), body.slice(250)];
    const fetchMock = vi.fn(async () => streamResponse(chunks));
    vi.stubGlobal("fetch", fetchMock);

    const adapter = createRestAdapter({
      config: resolveConfig({
        endpoints: { chat: "https://api.example.com/chat" },
        auth: { token: "secret-token", credentials: "include" },
      }),
    });
    const { handlers, tokens, calls } = collectHandlers();
    const answer = await adapter.streamChat(request, handlers);

    expect(answer).toBe("Hello world");
    expect(tokens).toEqual(["Hello ", "world"]);
    expect(calls.status).toEqual(["Looking that up..."]);
    expect(calls.suggestions).toEqual([["Next", "Another"]]);
    expect(calls.clarify).toEqual([
      { question: "Which role?", options: ["Analyst", "Manager"] },
    ]);
    expect(calls.consent).toEqual([{ question: "Share details?", yes: "Yes", no: "No" }]);
    expect(calls.path).toHaveLength(1);
    expect(calls.courses).toHaveLength(1);
    expect(calls.showLeadForm).toHaveLength(1);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchCall(fetchMock);
    expect(url).toBe("https://api.example.com/chat");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("include");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Authorization: "Bearer secret-token",
    });
    expect(JSON.parse(String(init.body))).toEqual({
      messages: request.messages,
      conversation_id: "conv-1",
      metadata: request.metadata,
    });
  });

  it("flushes a trailing SSE event without a final blank line", async () => {
    const fetchMock = vi.fn(async () =>
      streamResponse([`data: ${JSON.stringify({ type: "token", text: "Tail" })}`])
    );
    vi.stubGlobal("fetch", fetchMock);
    const adapter = createRestAdapter({ config: resolveConfig({}) });
    const { handlers, tokens } = collectHandlers();
    await expect(adapter.streamChat(request, handlers)).resolves.toBe("Tail");
    expect(tokens).toEqual(["Tail"]);
  });

  it("supports custom request/event mapping", async () => {
    const fetchMock = vi.fn(async () =>
      streamResponse(["data: pong\n\n", "data: ignore-me\n\n"])
    );
    vi.stubGlobal("fetch", fetchMock);
    const adapter = createRestAdapter({
      config: resolveConfig({
        mapping: {
          buildRequestBody: (req) => ({ input: req.userMessage?.content, turns: req.messages.length }),
          parseEvent: (data) => (data === "pong" ? { type: "token", text: "PONG" } : null),
        },
      }),
    });
    const { handlers } = collectHandlers();
    await expect(adapter.streamChat(request, handlers)).resolves.toBe("PONG");
    const [, init] = fetchCall(fetchMock);
    expect(JSON.parse(String(init.body))).toEqual({ input: "Hello", turns: 1 });
  });

  it("handles non-streaming JSON responses and parseResponse overrides", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ reply: "Plain reply" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const adapter = createRestAdapter({ config: resolveConfig({}) });
    const first = collectHandlers();
    await expect(adapter.streamChat(request, first.handlers)).resolves.toBe("Plain reply");
    expect(first.tokens).toEqual(["Plain reply"]);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ events: [{ type: "token", text: "A" }, { type: "suggestions", items: ["S"] }] }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
      )
    );
    const second = collectHandlers();
    await expect(adapter.streamChat(request, second.handlers)).resolves.toBe("A");
    expect(second.calls.suggestions).toEqual([["S"]]);

    const mappedAdapter = createRestAdapter({
      config: resolveConfig({
        mapping: {
          parseResponse: (data) => {
            const value = data as { custom?: string };
            return value.custom === "ok"
              ? [
                  { type: "token", text: "Mapped " },
                  { type: "token", text: "reply" },
                ]
              : null;
          },
        },
      }),
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ custom: "ok" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      )
    );
    const third = collectHandlers();
    await expect(mappedAdapter.streamChat(request, third.handlers)).resolves.toBe("Mapped reply");
    expect(third.tokens).toEqual(["Mapped ", "reply"]);
  });

  it("resolves async auth tokens and custom headers", async () => {
    const fetchMock = vi.fn(async () =>
      streamResponse([`data: ${JSON.stringify({ type: "token", text: "ok" })}\n\n`])
    );
    vi.stubGlobal("fetch", fetchMock);
    const getToken = vi.fn(async () => "short-lived");
    const headers = vi.fn(async () => ({ "X-Tenant": "acme" }));
    const adapter = createRestAdapter({
      config: resolveConfig({
        auth: {
          header: "X-Token",
          scheme: "",
          headers,
          token: "fallback-token",
          getToken,
          credentials: "same-origin",
        },
      }),
    });
    await adapter.streamChat(request, collectHandlers().handlers);
    expect(getToken).toHaveBeenCalledTimes(1);
    expect(headers).toHaveBeenCalledTimes(1);
    const [, init] = fetchCall(fetchMock);
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      "X-Tenant": "acme",
      "X-Token": "short-lived",
    });

    getToken.mockRejectedValueOnce(new Error("token endpoint down"));
    fetchMock.mockClear();
    await adapter.streamChat(request, collectHandlers().handlers);
    const [, fallbackInit] = fetchCall(fetchMock);
    expect((fallbackInit.headers as Record<string, string>)["X-Token"]).toBe("fallback-token");
  });

  it("throws ChatHttpError for non-ok responses and SSE error events", async () => {
    const adapter = createRestAdapter({ config: resolveConfig({}) });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("conflict", { status: 409 }))
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toMatchObject({
      name: "ChatHttpError",
      status: 409,
    });
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toBeInstanceOf(ChatHttpError);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => streamResponse([sseBody([{ type: "error", message: "Backend exploded" }])]))
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toThrow(
      "Backend exploded"
    );

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => streamResponse([sseBody([{ type: "status", text: "only status" }, { type: "done" }])]))
    );
    await expect(adapter.streamChat(request, collectHandlers().handlers)).rejects.toThrow(
      "Empty response from assistant"
    );
  });

  it("manages sessions through configurable endpoints", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ session_id: "sess-123" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      )
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("no", { status: 404 }))
      .mockResolvedValueOnce(new Response("no", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const adapter = createRestAdapter({
      config: resolveConfig({
        endpoints: { session: "https://api.example.com/session" },
        auth: { token: "t" },
      }),
    });

    await expect(adapter.createSession({ page_url: "x" })).resolves.toBe("sess-123");
    expect(fetchCall(fetchMock)[0]).toBe("https://api.example.com/session");
    expect(JSON.parse(String(fetchCall(fetchMock)[1].body))).toEqual({
      metadata: { page_url: "x" },
    });

    await expect(adapter.restoreSession("a/b c")).resolves.toBe(true);
    expect(fetchCall(fetchMock, 1)[0]).toBe(
      "https://api.example.com/session/a%2Fb%20c/history"
    );
    await expect(adapter.restoreSession("gone")).resolves.toBe(false);

    await adapter.endSession("a/b");
    expect(fetchCall(fetchMock, 3)[0]).toBe("https://api.example.com/session/a%2Fb/end");
    expect(fetchCall(fetchMock, 3)[1].method).toBe("POST");
  });

  it("submits leads, returns backend errors, and reports feedback", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ saved: true, message: "Thanks" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const adapter = createRestAdapter({
      config: resolveConfig({
        endpoints: { lead: "https://api.example.com/lead", feedback: "https://api.example.com/feedback" },
        auth: { token: "t" },
      }),
    });

    const lead = {
      fullname: "Ada Lovelace",
      email: "ada@example.com",
      consent: true,
      chat_summary: "Wants courses",
    };
    await expect(adapter.submitLead(lead)).resolves.toEqual({ saved: true, message: "Thanks" });
    expect(JSON.parse(String(fetchCall(fetchMock)[1].body))).toEqual(lead);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ error: "Invalid email" }), {
          status: 422,
          headers: { "content-type": "application/json" },
        })
      )
    );
    await expect(adapter.submitLead(lead)).rejects.toThrow("Invalid email");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ saved: true }), { status: 200 }))
    );
    await expect(
      adapter.submitFeedback({ conversation_id: "c1", message_sequence: 2, helpful: true })
    ).resolves.toBe(true);
    const feedbackCall = fetchCall(globalThis.fetch as unknown as ReturnType<typeof vi.fn>);
    expect(feedbackCall[0]).toBe("https://api.example.com/feedback");
    expect(JSON.parse(String(feedbackCall[1].body))).toEqual({
      conversation_id: "c1",
      message_sequence: 2,
      helpful: true,
    });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("bad", { status: 500 })));
    await expect(
      adapter.submitFeedback({ conversation_id: "c1", helpful: false })
    ).resolves.toBe(false);
  });

  it("tracks analytics events and link clicks through the REST adapter", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const adapter = createRestAdapter({
      config: resolveConfig({
        endpoints: { analytics: "https://api.example.com/events", linkClick: "https://api.example.com/link-click" },
        auth: { token: "t" },
      }),
    });

    adapter.trackEvent({ event_name: "chat_open", params: { via: "launcher" }, conversation_id: "c1" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/events",
      expect.objectContaining({ method: "POST", keepalive: true })
    );
    const eventBody = JSON.parse(String(fetchCall(fetchMock)[1].body));
    expect(eventBody).toMatchObject({ event_name: "chat_open", params: { via: "launcher" }, conversation_id: "c1" });

    const long = "x".repeat(3000);
    adapter.trackLinkClick({
      conversation_id: "c1",
      url: `https://www.managementconcepts.com/course/${long}`,
      label: "y".repeat(700),
      source: "course",
      page_path: `/page/${long}`,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const clickCall = fetchCall(fetchMock, 1);
    expect(clickCall[0]).toBe("https://api.example.com/link-click");
    const clickBody = JSON.parse(String(clickCall[1].body));
    expect(clickBody.url).toHaveLength(2000);
    expect(clickBody.label).toHaveLength(500);
    expect(clickBody.page_path).toHaveLength(2000);
    expect(clickBody.source).toBe("course");
  });
});
