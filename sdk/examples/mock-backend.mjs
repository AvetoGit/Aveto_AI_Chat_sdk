import http from "node:http";
import { fileURLToPath } from "node:url";

/**
 * Minimal dependency-free mock backend implementing the widget REST/SSE protocol.
 * Used by all consumer examples so they run without the production backend.
 */

function corsHeaders(req) {
  const origin = req.headers.origin || "*";
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,HEAD,OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Token, X-Tenant, X-Custom, X-Conversation, X-Async",
    Vary: "Origin",
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", () => resolve(""));
  });
}

function json(res, status, payload, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(payload));
}

function sseSend(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function writeAnswer(res, text, closedRef, timers) {
  const words = text.split(/(\s+)/).filter(Boolean);
  let index = 0;
  const writeNext = () => {
    if (closedRef.closed) return;
    if (index >= words.length) return;
    sseSend(res, { type: "token", text: words[index] });
    index += 1;
    const timer = setTimeout(writeNext, 25);
    timers.add(timer);
  };
  writeNext();
  const finished = setInterval(() => {
    if (closedRef.closed) {
      clearInterval(finished);
      return;
    }
    if (index >= words.length) {
      clearInterval(finished);
      sseSend(res, { type: "suggestions", items: [
        "Show me leadership courses",
        "I need training for my team",
        "Help me find the right course for my role.",
      ] });
      sseSend(res, { type: "done" });
      if (!res.writableEnded) res.end();
    }
  }, 20);
  timers.add(finished);
}

export function createMockBackendHandler(options = {}) {
  const { onRequest } = options;
  let sessionCounter = 0;
  let apiCounter = 0;

  const handler = async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const path = url.pathname;
    const cors = corsHeaders(req);

    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      res.end();
      return;
    }

    if (onRequest) {
      try {
        onRequest(req.method, path);
      } catch {
        /* logging must never break the mock */
      }
    }

    if (req.method === "POST" && path === "/api/session") {
      const body = await readBody(req);
      sessionCounter += 1;
      const sessionId = `demo-session-${sessionCounter}`;
      json(
        res,
        200,
        { session_id: sessionId, echoed_metadata: body ? JSON.parse(body).metadata ?? null : null },
        { ...cors, "Set-Cookie": `mc_chat_session=${sessionId}; Path=/; HttpOnly; SameSite=Lax` }
      );
      return;
    }

    const historyMatch = path.match(/^\/api\/session\/([^/]+)\/history$/);
    if (req.method === "GET" && historyMatch) {
      json(res, 200, { session_id: decodeURIComponent(historyMatch[1]), messages: [] }, cors);
      return;
    }

    const endMatch = path.match(/^\/api\/session\/([^/]+)\/end$/);
    if (req.method === "POST" && endMatch) {
      json(res, 200, { ended: true }, cors);
      return;
    }

    if (req.method === "POST" && path === "/api/chat-bot") {
      const raw = await readBody(req);
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const lastUser = [...messages].reverse().find((turn) => turn?.role === "user") || {};
      const message = String(lastUser.content || "").trim() || "Hello";
      const lower = message.toLowerCase();

      const answer =
        `This is a demo response to "${message}". ` +
        "A good starting point is the [Leadership Foundations](https://www.managementconcepts.com/course/leadership-foundations) course.";

      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        ...cors,
      });
      const closedRef = { closed: false };
      const timers = new Set();
      req.on("close", () => {
        closedRef.closed = true;
        for (const timer of timers) {
          clearTimeout(timer);
          clearInterval(timer);
        }
      });

      sseSend(res, { type: "status", text: "Searching the catalog..." });
      if (/form|contact|support/.test(lower)) {
        sseSend(res, { type: "show_lead_form" });
      }
      writeAnswer(res, answer, closedRef, timers);
      return;
    }

    if (
      req.method === "POST" &&
      (path === "/api/direct-chat" || path === "/api/chat-proxy")
    ) {
      const raw = await readBody(req);
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }
      const history = Array.isArray(body.messages) ? body.messages : [];
      const lastUser = [...history].reverse().find((turn) => turn?.role === "user") || {};
      const message = String(body.message || lastUser.content || "").trim() || "Hello";
      apiCounter += 1;
      const conversationId = String(body.conversationId || `api-session-${apiCounter}`);
      const label = path === "/api/chat-proxy" ? "proxy" : "direct";
      json(
        res,
        200,
        {
          message: `Demo ${label} response to "${message}".`,
          conversationId,
          metadata: { endpoint: path, historyTurns: history.length },
        },
        cors
      );
      return;
    }

    if (path === "/api/echo") {
      const raw = req.method === "GET" || req.method === "HEAD" ? "" : await readBody(req);
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }
      const query = Object.fromEntries(url.searchParams.entries());
      const queryMessage = url.searchParams.get("message") || "";
      const message = String(body.message ?? queryMessage ?? "").trim() || "Hello";
      const conversationId = body.conversationId ?? url.searchParams.get("conversationId") ?? null;
      json(
        res,
        200,
        {
          message: `Echo: ${message}`,
          conversationId,
          metadata: {
            method: req.method,
            body,
            query,
            headers: {
              authorization: req.headers.authorization || null,
              custom: req.headers["x-custom"] || null,
              async: req.headers["x-async"] || null,
              conversation: req.headers["x-conversation"] || null,
            },
          },
        },
        cors
      );
      return;
    }

    if (req.method === "POST" && path === "/api/aliases") {
      await readBody(req);
      json(
        res,
        200,
        { reply: "Alias reply", session_id: "alias-session", metadata: { provider: "alias" } },
        cors
      );
      return;
    }

    if (req.method === "POST" && path === "/api/error") {
      await readBody(req);
      json(res, 502, { detail: "Upstream model unavailable" }, cors);
      return;
    }

    if (req.method === "POST" && path === "/api/slow") {
      const raw = await readBody(req);
      let body = {};
      try {
        body = raw ? JSON.parse(raw) : {};
      } catch {
        body = {};
      }
      const delay = Math.min(Math.max(Number(body.delayMs || url.searchParams.get("delayMs") || 200), 0), 2000);
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (!res.destroyed && !res.writableEnded) {
        json(res, 200, { message: "Slow response", conversationId: body.conversationId || null }, cors);
      }
      return;
    }

    if (req.method === "POST" && path === "/api/lead") {
      const raw = await readBody(req);
      let payload = {};
      try {
        payload = raw ? JSON.parse(raw) : {};
      } catch {
        payload = {};
      }
      const saved = Boolean(payload.encrypted_lead || payload.email);
      json(res, saved ? 200 : 400, saved ? { saved: true, message: "Lead captured (demo)" } : { error: "Invalid lead payload" }, cors);
      return;
    }

    if (req.method === "POST" && path === "/api/feedback") {
      await readBody(req);
      json(res, 200, { saved: true }, cors);
      return;
    }

    if (req.method === "POST" && (path === "/api/events" || path === "/api/link-click")) {
      await readBody(req);
      res.writeHead(204, cors);
      res.end();
      return;
    }

    json(res, 404, { error: `Unknown endpoint: ${path}` }, cors);
  };

  return handler;
}

export function startMockBackend({ port = 8787, host = "127.0.0.1", quiet = false, onRequest } = {}) {
  const handler = createMockBackendHandler({ onRequest });
  const server = http.createServer((req, res) => {
    handler(req, res).catch((error) => {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json", ...corsHeaders(req) });
      }
      res.end(JSON.stringify({ error: error instanceof Error ? error.message : "Mock backend error" }));
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const address = server.address();
      const actualPort = typeof address === "object" && address ? address.port : port;
      const url = `http://${host}:${actualPort}`;
      if (!quiet) console.log(`Mock chat backend listening on ${url}`);
      resolve({
        server,
        url,
        port: actualPort,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  const portArg = process.argv.find((arg) => arg.startsWith("--port="));
  const port = portArg ? Number(portArg.split("=")[1]) : Number(process.env.PORT || 8787);
  const quiet = process.argv.includes("--quiet");
  startMockBackend({ port, quiet, onRequest: quiet ? undefined : (method, path) => console.log(`${method} ${path}`) }).catch(
    (error) => {
      console.error(error);
      process.exit(1);
    }
  );
}
