import http from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createMockBackendHandler } from "../mock-backend.mjs";

/**
 * Backend-rendered HTML example.
 *
 * The Node server injects tenant/branding configuration into the HTML response,
 * serves the built SDK bundle from dist/, and handles the chat API on the same
 * origin (no CORS or client-side secrets required).
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
const sdkRoot = resolve(__dirname, "../..");
const bundlePath = join(sdkRoot, "dist/chatbot-widget.iife.js");

const PORT = Number(process.env.PORT || 8790);

const tenant = {
  id: "server-rendered-demo",
  name: "Demo Organization",
  primary: "#1d4ed8",
  logoText: "D",
};

const widgetConfig = {
  id: tenant.id,
  title: "Mento Demo",
  subtitle: "Server-rendered config",
  welcomeMessage: `Welcome to ${tenant.name}! This config was injected by the server.`,
  placeholder: "Ask a question...",
  position: "bottom-right",
  theme: {
    mode: "light",
    colors: {
      primary: tenant.primary,
      primaryHover: "#1e40af",
      userBubble: tenant.primary,
    },
  },
  branding: {
    organization: tenant.name,
    brandName: "Mento Demo",
    logoText: tenant.logoText,
    footer: `Powered by ${tenant.name}`,
  },
  // Same-origin defaults (/api/chat-bot, /api/session, ...) are served by this server.
};

function serializeForScript(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function renderPage() {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Backend-rendered HTML Example</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 0; background: #eef2ff; color: #1e293b; }
      main { max-width: 720px; margin: 0 auto; padding: 48px 24px; }
      .card { background: #fff; border-radius: 12px; padding: 24px; box-shadow: 0 8px 24px rgba(30, 58, 138, 0.12); }
      button { margin: 4px 8px 4px 0; padding: 8px 14px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; cursor: pointer; }
      pre { background: #0f172a; color: #bfdbfe; padding: 16px; border-radius: 8px; max-height: 240px; overflow: auto; white-space: pre-wrap; font-size: 13px; }
    </style>
  </head>
  <body>
    <main>
      <div class="card">
        <h1>Backend-rendered HTML</h1>
        <p>
          Tenant: <strong>${tenant.name}</strong>. The server injected
          <code>window.__CHATBOT_CONFIG__</code> into this HTML response and serves the SDK bundle
          plus the <code>/api/*</code> protocol on this origin.
        </p>
        <div>
          <button id="open-btn" type="button">Open</button>
          <button id="close-btn" type="button">Close</button>
          <button id="toggle-btn" type="button">Toggle</button>
        </div>
        <pre id="log">Initializing...</pre>
      </div>
    </main>
    <script>window.__CHATBOT_CONFIG__ = ${serializeForScript(widgetConfig)};</script>
    <script src="/sdk/chatbot-widget.iife.js"></script>
    <script>
      (function () {
        const logEl = document.getElementById("log");
        const lines = [];
        const log = (message, detail) => {
          lines.unshift(\`[\${new Date().toLocaleTimeString()}] \${message}\${detail ? " " + JSON.stringify(detail) : ""}\`);
          logEl.textContent = lines.slice(0, 30).join("\\n");
        };

        const config = Object.assign({}, window.__CHATBOT_CONFIG__, {
          events: {
            onOpen: (detail) => log("opened", detail),
            onClose: (detail) => log("closed", detail),
            onMessageSent: (detail) => log("message sent", { content: detail.message.content }),
            onMessageReceived: (detail) => log("message received", { content: detail.message.content }),
            onError: (detail) => log("error", { message: detail.message, source: detail.source }),
          },
        });

        const widget = window.ChatbotWidget.init({ container: "body", config });
        log("widget initialized", { id: widget.id });

        document.getElementById("open-btn").addEventListener("click", () => widget.open());
        document.getElementById("close-btn").addEventListener("click", () => widget.close());
        document.getElementById("toggle-btn").addEventListener("click", () => widget.toggle());
      })();
    </script>
  </body>
</html>`;
}

const mockApi = createMockBackendHandler({
  onRequest: (method, path) => console.log(`[api] ${method} ${path}`),
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  try {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(renderPage());
      return;
    }
    if (url.pathname === "/sdk/chatbot-widget.iife.js") {
      const bundle = await readFile(bundlePath);
      res.writeHead(200, {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(bundle);
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      await mockApi(req, res);
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  } catch (error) {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end(error instanceof Error ? error.message : "Server error");
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Backend-rendered example running at http://127.0.0.1:${PORT}`);
});
