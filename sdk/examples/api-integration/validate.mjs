import assert from "node:assert/strict";
import { startMockBackend } from "../mock-backend.mjs";
import {
  normalizeApiResponse,
  resolveAdapter,
  resolveApiTemplate,
  resolveConfig,
} from "../../dist/chatbot-widget.es.js";

/**
 * Reference validation matrix for every supported chat integration approach.
 *
 * Run after building the SDK:
 *   cd frontend/sdk && npm run build && node examples/api-integration/validate.mjs
 */

let passed = 0;
const failures = [];

function section(title) {
  console.log(`\n${title}`);
}

async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.log(`  FAIL  ${name}`);
    console.log(`        ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function expectRejects(promise, pattern) {
  await assert.rejects(promise, (error) => {
    assert.match(error instanceof Error ? error.message : String(error), pattern);
    return true;
  });
}

function makeRequest(message, conversationId) {
  return {
    messages: [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi there" },
      { role: "user", content: message },
    ],
    uiMessages: [],
    userMessage: { id: "u-1", role: "user", content: message, timestamp: new Date() },
    ...(conversationId !== undefined ? { conversationId } : {}),
    metadata: { page_url: "https://example.com/demo" },
  };
}

async function runStream(adapter, request, signal) {
  const tokens = [];
  const responses = [];
  const statuses = [];
  const answer = await adapter.streamChat(
    request,
    {
      onToken: (token) => tokens.push(token),
      onResponse: (response) => responses.push(response),
      onStatus: (status) => statuses.push(status),
    },
    signal
  );
  return { answer, tokens, responses, statuses };
}

const backend = await startMockBackend({ port: 0, quiet: true });
const base = backend.url;

try {
  section("Shared response normalization and templates");

  await check("normalize standard shape, aliases, string and OpenAI-style responses", () => {
    assert.deepEqual(
      normalizeApiResponse({ message: "Hi", conversationId: "c-1", metadata: { a: 1 } }),
      { message: "Hi", conversationId: "c-1", metadata: { a: 1 } }
    );
    assert.deepEqual(normalizeApiResponse({ reply: "R", session_id: "s-1" }), {
      message: "R",
      conversationId: "s-1",
      metadata: {},
    });
    assert.deepEqual(normalizeApiResponse("Plain"), {
      message: "Plain",
      conversationId: null,
      metadata: {},
    });
    assert.equal(
      normalizeApiResponse({ choices: [{ message: { content: "OpenAI" } }] }).message,
      "OpenAI"
    );
  });

  await check("resolve exact, embedded, encoded and dotted template values", () => {
    const values = {
      message: "find courses",
      conversationId: "conv-1",
      history: [{ role: "user", content: "Hi" }],
      metadata: { page_url: "https://example.com/a?x=1" },
    };
    assert.deepEqual(
      resolveApiTemplate(
        { message: "{{message}}", history: "{{history}}", page: "{{metadata.page_url}}" },
        values
      ),
      {
        message: "find courses",
        history: [{ role: "user", content: "Hi" }],
        page: "https://example.com/a?x=1",
      }
    );
    assert.equal(resolveApiTemplate("Hi {{message}}", values), "Hi find courses");
    assert.equal(
      resolveApiTemplate("{{metadata.page_url}}", values, { encode: true }),
      encodeURIComponent("https://example.com/a?x=1")
    );
    assert.equal(resolveApiTemplate("{{missing}}", values), "");
  });

  section("Approach 1: apiConfig (declarative direct HTTP API)");

  const apiConfigAdapter = resolveAdapter(
    resolveConfig({
      botId: "123",
      apiConfig: {
        url: `${base}/api/direct-chat`,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: {
          message: "{{message}}",
          conversationId: "{{conversationId}}",
          history: "{{history}}",
          messages: "{{messages}}",
          botId: "{{botId}}",
        },
        timeoutMs: 5000,
      },
    })
  );

  await check("POST happy path returns normalized response and tokens", async () => {
    const result = await runStream(apiConfigAdapter, makeRequest("Hello"));
    assert.equal(result.answer, 'Demo direct response to "Hello".');
    assert.deepEqual(result.tokens, [result.answer]);
    assert.equal(result.responses.length, 1);
    assert.ok(result.responses[0].conversationId?.startsWith("api-session-"));
    assert.equal(result.responses[0].metadata.endpoint, "/api/direct-chat");
    assert.equal(result.responses[0].metadata.historyTurns, 3);
  });

  await check("conversationId from first response is sent on next request", async () => {
    const first = await runStream(apiConfigAdapter, makeRequest("First"));
    const conversationId = first.responses[0].conversationId;
    assert.ok(conversationId);
    const second = await runStream(apiConfigAdapter, makeRequest("Second", conversationId));
    assert.equal(second.responses[0].conversationId, conversationId);
    assert.match(second.answer, /Second/);
  });

  await check("templates resolve in headers/body and auth getToken adds header", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        botId: "bot-9",
        auth: { getToken: async () => "short-lived-token" },
        apiConfig: {
          url: `${base}/api/echo`,
          method: "POST",
          headers: async () => ({ "X-Async": "yes", "X-Custom": "{{message}}" }),
          body: {
            message: "{{message}}",
            conversationId: "{{conversationId}}",
            page: "{{metadata.page_url}}",
            history: "{{history}}",
            botId: "{{botId}}",
          },
        },
      })
    );
    const result = await runStream(adapter, makeRequest("Template test", "conv-template"));
    assert.equal(result.answer, "Echo: Template test");
    const meta = result.responses[0].metadata;
    assert.equal(meta.body.page, "https://example.com/demo");
    assert.equal(meta.body.botId, "bot-9");
    assert.equal(meta.body.conversationId, "conv-template");
    assert.equal(meta.body.history.length, 3);
    assert.equal(meta.headers.authorization, "Bearer short-lived-token");
    assert.equal(meta.headers.custom, "Template test");
    assert.equal(meta.headers.async, "yes");
  });

  await check("GET converts body/query templates to query params", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: {
          url: `${base}/api/echo?existing=1`,
          method: "GET",
          headers: { "Content-Type": "application/json" },
          query: { extra: "{{message}}", tag: ["a", "b"] },
          body: { message: "{{message}}", conversationId: "{{conversationId}}" },
        },
      })
    );
    const result = await runStream(adapter, makeRequest("Query test", "conv-q"));
    assert.equal(result.answer, "Echo: Query test");
    const meta = result.responses[0].metadata;
    assert.equal(meta.method, "GET");
    assert.equal(meta.query.existing, "1");
    assert.equal(meta.query.extra, "Query test");
    assert.equal(meta.query.message, "Query test");
    assert.equal(meta.query.conversationId, "conv-q");
    assert.deepEqual(meta.body, {});
  });

  await check("response aliases are normalized (reply/session_id/metadata)", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: { url: `${base}/api/aliases`, method: "POST" },
      })
    );
    const result = await runStream(adapter, makeRequest("Aliases"));
    assert.equal(result.answer, "Alias reply");
    assert.deepEqual(result.tokens, ["Alias reply"]);
    assert.equal(result.responses[0].conversationId, "alias-session");
    assert.deepEqual(result.responses[0].metadata, { provider: "alias" });
  });

  await check("mapResponse receives raw data/context and maps to common shape", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        botId: "mapper-bot",
        apiConfig: {
          url: `${base}/api/echo`,
          method: "POST",
          body: { message: "{{message}}" },
          mapResponse: (data, context) => ({
            message: `Mapped:${data.message}`,
            conversation_id: "mapped-conv",
            metadata: { contextMessage: context.message, botId: context.botId },
          }),
        },
      })
    );
    const result = await runStream(adapter, makeRequest("Map me"));
    assert.equal(result.answer, "Mapped:Echo: Map me");
    assert.equal(result.responses[0].conversationId, "mapped-conv");
    assert.deepEqual(result.responses[0].metadata, {
      contextMessage: "Map me",
      botId: "mapper-bot",
    });
  });

  await check("non-2xx response throws ChatHttpError with API detail", async () => {
    const adapter = resolveAdapter(
      resolveConfig({ apiConfig: { url: `${base}/api/error`, method: "POST" } })
    );
    await assert.rejects(runStream(adapter, makeRequest("Fail")), (error) => {
      assert.equal(error.name, "ChatHttpError");
      assert.equal(error.status, 502);
      assert.equal(error.message, "Upstream model unavailable");
      return true;
    });
  });

  await check("timeout aborts slow request with clear error", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: { url: `${base}/api/slow`, method: "POST", timeoutMs: 20 },
      })
    );
    await expectRejects(runStream(adapter, makeRequest("Slow")), /timed out after 20ms/);
    await new Promise((resolve) => setTimeout(resolve, 230));
  });

  await check("network failure reports CORS/network guidance", async () => {
    const adapter = resolveAdapter(
      resolveConfig({ apiConfig: { url: "http://127.0.0.1:1/chat", method: "POST" } })
    );
    await expectRejects(runStream(adapter, makeRequest("Unreachable")), /CORS configuration/);
  });

  await check("invalid URL, method and timeout are rejected", async () => {
    const invalidConfigs = [
      { url: "" },
      { url: "javascript:alert(1)" },
      { url: "//evil.example.com/chat" },
      { url: "api/chat" },
      { url: "https://user:pass@api.example.com/chat" },
      { url: "https://api.example.com/chat#frag" },
      { url: "https://api.example.com/chat", method: "TRACE" },
      { url: "https://api.example.com/chat", timeoutMs: 0 },
    ];
    for (const apiConfig of invalidConfigs) {
      const adapter = resolveAdapter(resolveConfig({ apiConfig }));
      await expectRejects(runStream(adapter, makeRequest("Invalid")), /./);
    }
  });

  section("Approach 2: apiHandler (custom async function)");

  await check("handler receives message/context and returns common response", async () => {
    let seen;
    const handler = async (message, context) => {
      seen = { message, context };
      return {
        message: "Handled reply",
        conversationId: "handler-conv",
        metadata: { mode: "handler" },
      };
    };
    const adapter = resolveAdapter(
      resolveConfig({ botId: "bot-7", apiHandler: handler })
    );
    const result = await runStream(adapter, makeRequest("Handler test", "conv-h"));
    assert.equal(result.answer, "Handled reply");
    assert.deepEqual(result.tokens, ["Handled reply"]);
    assert.deepEqual(result.responses[0], {
      message: "Handled reply",
      conversationId: "handler-conv",
      metadata: { mode: "handler" },
    });
    assert.equal(seen.message, "Handler test");
    assert.equal(seen.context.botId, "bot-7");
    assert.equal(seen.context.conversationId, "conv-h");
    assert.equal(seen.context.history.length, 3);
    assert.deepEqual(seen.context.messages, []);
    assert.deepEqual(seen.context.metadata, { page_url: "https://example.com/demo" });
    assert.ok(seen.context.signal instanceof AbortSignal);
    assert.equal(typeof seen.context.handlers.onToken, "function");
  });

  await check("handler returning a string works without duplicates", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiHandler: async (message) => {
          const response = await Promise.resolve(`Echo: ${message}`);
          return response;
        },
      })
    );
    const result = await runStream(adapter, makeRequest("String reply"));
    assert.equal(result.answer, "Echo: String reply");
    assert.deepEqual(result.tokens, ["Echo: String reply"]);
  });

  await check("handler streams through context.handlers.onToken without duplicates", async () => {
    const streaming = resolveAdapter(
      resolveConfig({
        apiHandler: async (message, context) => {
          context.handlers.onToken("Streamed ");
          context.handlers.onToken(message);
          return undefined;
        },
      })
    );
    const streamed = await runStream(streaming, makeRequest("Handler stream"));
    assert.equal(streamed.answer, "Streamed Handler stream");
    assert.deepEqual(streamed.tokens, ["Streamed ", "Handler stream"]);

    const both = resolveAdapter(
      resolveConfig({
        apiHandler: async (message, context) => {
          context.handlers.onToken(`Same ${message}`);
          return { message: `Same ${message}`, conversationId: "stream-conv" };
        },
      })
    );
    const combined = await runStream(both, makeRequest("Stream"));
    assert.equal(combined.answer, "Same Stream");
    assert.deepEqual(combined.tokens, ["Same Stream"]);
    assert.equal(combined.responses[0].conversationId, "stream-conv");
  });

  await check("handler can call a real JSON API with fetch", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiHandler: async (message, context) => {
          const response = await fetch(`${base}/api/direct-chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message,
              conversationId: context.conversationId,
              history: context.history,
            }),
            signal: context.signal,
          });
          if (!response.ok) throw new Error(`API error ${response.status}`);
          const data = await response.json();
          return {
            message: data.message,
            conversationId: data.conversationId,
            metadata: data.metadata,
          };
        },
      })
    );
    const result = await runStream(adapter, makeRequest("Fetch handler"));
    assert.equal(result.answer, 'Demo direct response to "Fetch handler".');
    assert.ok(result.responses[0].conversationId?.startsWith("api-session-"));
    assert.equal(result.responses[0].metadata.endpoint, "/api/direct-chat");
  });

  await check("handler errors and empty responses propagate clearly", async () => {
    const failing = resolveAdapter(
      resolveConfig({
        apiHandler: async () => {
          throw new Error("Custom handler failure");
        },
      })
    );
    await expectRejects(runStream(failing, makeRequest("Error")), /Custom handler failure/);

    const empty = resolveAdapter(
      resolveConfig({ apiHandler: async () => ({ message: "   " }) })
    );
    await expectRejects(
      runStream(empty, makeRequest("Empty")),
      /Empty response from assistant/
    );
  });

  await check("handler receives abort signal", async () => {
    const controller = new AbortController();
    const adapter = resolveAdapter(
      resolveConfig({
        apiHandler: async (_message, context) =>
          new Promise((_resolve, reject) => {
            context.signal.addEventListener("abort", () => {
              const error = new Error("Handler aborted");
              error.name = "AbortError";
              reject(error);
            });
          }),
      })
    );
    const pending = runStream(adapter, makeRequest("Abort"), controller.signal);
    controller.abort();
    await expectRejects(pending, /Handler aborted/);
  });

  section("Approach 3: backend proxy endpoint");

  await check("proxy endpoint receives message/context and returns common response", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        apiConfig: {
          url: `${base}/api/chat-proxy`,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: {
            message: "{{message}}",
            conversationId: "{{conversationId}}",
            messages: "{{messages}}",
            metadata: "{{metadata}}",
          },
          timeoutMs: 5000,
        },
      })
    );
    const first = await runStream(adapter, makeRequest("Proxy hello"));
    assert.equal(first.answer, 'Demo proxy response to "Proxy hello".');
    assert.ok(first.responses[0].conversationId?.startsWith("api-session-"));
    assert.equal(first.responses[0].metadata.endpoint, "/api/chat-proxy");
    assert.equal(first.responses[0].metadata.historyTurns, 3);

    const conversationId = first.responses[0].conversationId;
    const second = await runStream(adapter, makeRequest("Proxy next", conversationId));
    assert.equal(second.responses[0].conversationId, conversationId);
    assert.match(second.answer, /Proxy next/);
  });

  await check("proxy failure and timeout paths return clear errors", async () => {
    const failing = resolveAdapter(
      resolveConfig({ apiConfig: { url: `${base}/api/error`, method: "POST" } })
    );
    await assert.rejects(runStream(failing, makeRequest("Fail")), (error) => {
      assert.equal(error.name, "ChatHttpError");
      assert.equal(error.status, 502);
      return true;
    });

    const slow = resolveAdapter(
      resolveConfig({
        apiConfig: { url: `${base}/api/slow`, method: "POST", timeoutMs: 20 },
      })
    );
    await expectRejects(runStream(slow, makeRequest("Slow")), /timed out after 20ms/);
    await new Promise((resolve) => setTimeout(resolve, 230));
  });

  await check("proxy mode needs no browser auth config and disables sessions by default", () => {
    const config = resolveConfig({
      apiConfig: { url: `${base}/api/chat-proxy`, method: "POST" },
    });
    assert.equal(config.auth?.token, undefined);
    assert.equal(config.auth?.getToken, undefined);
    assert.equal(config.auth?.headers, undefined);
    assert.equal(config.features.sessions, false);
  });

  section("Precedence, sessions and backward compatibility");

  await check("precedence: apiHandler > apiConfig > onMessage > adapter.streamChat", async () => {
    const handlerWins = resolveAdapter(
      resolveConfig({
        apiHandler: async () => "apiHandler",
        apiConfig: { url: `${base}/api/direct-chat` },
        onMessage: async () => "onMessage",
        adapter: { streamChat: async () => "adapter" },
      })
    );
    assert.equal((await runStream(handlerWins, makeRequest("Hi"))).answer, "apiHandler");

    const configWins = resolveAdapter(
      resolveConfig({
        apiConfig: {
          url: `${base}/api/direct-chat`,
          method: "POST",
          body: { message: "{{message}}" },
        },
        onMessage: async () => "onMessage",
        adapter: { streamChat: async () => "adapter" },
      })
    );
    assert.equal(
      (await runStream(configWins, makeRequest("Hi"))).answer,
      'Demo direct response to "Hi".'
    );

    const callbackWins = resolveAdapter(
      resolveConfig({
        onMessage: async () => "onMessage",
        adapter: { streamChat: async () => "adapter" },
      })
    );
    assert.equal((await runStream(callbackWins, makeRequest("Hi"))).answer, "onMessage");
  });

  await check("custom chat modes auto-disable sessions unless explicitly enabled", () => {
    assert.equal(
      resolveConfig({ apiConfig: { url: `${base}/api/direct-chat` } }).features.sessions,
      false
    );
    assert.equal(resolveConfig({ apiHandler: async () => "ok" }).features.sessions, false);
    assert.equal(resolveConfig({ onMessage: async () => "ok" }).features.sessions, false);
    assert.equal(
      resolveConfig({
        apiConfig: { url: `${base}/api/direct-chat` },
        features: { sessions: true },
      }).features.sessions,
      true
    );
  });

  await check("built-in REST/SSE adapter still streams status, tokens and answer", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        endpoints: { chat: `${base}/api/chat-bot` },
        features: { sessions: false },
      })
    );
    const result = await runStream(adapter, makeRequest("REST hello"));
    assert.match(result.answer, /demo response to "REST hello"/);
    assert.ok(result.tokens.length > 1);
    assert.ok(result.statuses.includes("Searching the catalog..."));
  });

  await check("legacy onMessage streaming and returned string behavior unchanged", async () => {
    const streaming = resolveAdapter(
      resolveConfig({
        onMessage: async ({ message, handlers }) => {
          handlers.onToken("Hello ");
          handlers.onToken(message);
        },
      })
    );
    const streamed = await runStream(streaming, makeRequest("Legacy"));
    assert.equal(streamed.answer, "Hello Legacy");
    assert.deepEqual(streamed.tokens, ["Hello ", "Legacy"]);

    const returning = resolveAdapter(
      resolveConfig({ onMessage: async ({ message }) => `Return: ${message}` })
    );
    const returned = await runStream(returning, makeRequest("Legacy"));
    assert.equal(returned.answer, "Return: Legacy");
    assert.deepEqual(returned.tokens, ["Return: Legacy"]);
  });

  await check("partial custom adapter keeps REST defaults", async () => {
    const adapter = resolveAdapter(
      resolveConfig({
        adapter: {
          streamChat: async () => "Custom adapter reply",
        },
        features: { sessions: false },
      })
    );
    const result = await runStream(adapter, makeRequest("Adapter"));
    assert.equal(result.answer, "Custom adapter reply");
    assert.equal(typeof adapter.createSession, "function");
    assert.equal(typeof adapter.restoreSession, "function");
    assert.equal(typeof adapter.submitLead, "function");
    assert.equal(typeof adapter.submitFeedback, "function");
  });
} finally {
  await backend.close();
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const failure of failures) {
    console.error(`\nFAILED: ${failure.name}\n`, failure.error);
  }
  process.exit(1);
}
