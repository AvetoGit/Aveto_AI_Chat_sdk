# Consumer examples

Each example consumes the **built SDK output** in `../dist` (not the source files) and talks to the
shared dependency-free mock backend in `mock-backend.mjs`.

## Build the SDK first

```bash
cd frontend/sdk
npm install
npm run build
```

## Start the mock backend

```bash
cd frontend/sdk/examples
node mock-backend.mjs          # http://127.0.0.1:8787
# optional: node mock-backend.mjs --port=8787
```

The mock implements `/api/session`, `/api/session/:id/history`, `/api/session/:id/end`,
`/api/chat-bot` (SSE streaming), `/api/lead`, `/api/feedback`, `/api/events` and `/api/link-click`
with CORS. It streams a demo answer, suggestions, and opens the lead form when the message mentions
`form`, `contact`, or `support`.

## Plain HTML + JavaScript (`plain-html/`)

No bundler or framework. Loads `../dist/chatbot-widget.iife.js` with a `<script>` tag and calls
`ChatbotWidget.init({ container, config })`; demonstrates theme customization, events, analytics,
`updateConfig` and `destroy`.

```bash
# from frontend/sdk (so ../../dist resolves from /examples/plain-html/)
python3 -m http.server 8788 --bind 127.0.0.1
# open http://127.0.0.1:8788/examples/plain-html/
# optional API override: .../examples/plain-html/?api=http://localhost:8787
```

## React (`react/`)

Vite + React 19 app importing the optional wrapper from `chatbot-widget-sdk/react`
(`"chatbot-widget-sdk": "file:../.."`). Demonstrates ref lifecycle controls, event props, config
updates and unmount/remount cleanup.

```bash
cd frontend/sdk/examples/react
npm install
npm run dev       # http://localhost:5173
npm run build     # tsc --noEmit && vite build
```

## Vue 3 (`vue/`)

Vite + Vue app using the `<ai-chatbot-widget>` custom element directly in the template
(`vite.config.js` marks it as a custom element), attributes for simple options, the JS `config`
property for nested options, DOM `chatbot:*` event listeners and element methods via a template ref.

```bash
cd frontend/sdk/examples/vue
npm install
npm run dev       # http://localhost:5174
npm run build
```

## Angular (`angular/`)

Angular 21 standalone app importing the typed script API (`init`, `ChatbotWidgetConfig`) from
`chatbot-widget-sdk`. It uses Angular signals for the event log and destroys the widget in
`ngOnDestroy`. Angular 21 is used because its engine range supports the Node 25 environment used
here; Node 20/22/24 LTS are recommended for production.

```bash
cd frontend/sdk/examples/angular
npm install
npm start         # ng serve, http://localhost:4200
npm run build     # output in dist/angular-example/browser
```

## Backend-rendered HTML (`backend-html/`)

A small Node server that renders HTML with server-injected configuration
(`window.__CHATBOT_CONFIG__`, safely JSON-escaped), serves the SDK IIFE bundle from `dist/`, and
serves the `/api/*` protocol on the same origin (no CORS or client-side credentials needed).

```bash
cd frontend/sdk/examples/backend-html
node server.mjs   # http://127.0.0.1:8790 (PORT env overrides)
```

## Notes

- Examples 1 and 5 use the IIFE bundle; React/Vue/Angular use the ES module package via
  `file:../..`. No consuming app installs React except the React example itself.
- After changing SDK source, run `npm run build` in `frontend/sdk` again so examples pick up the
  new `dist` output (restart Vite/ng serve if needed).
- `examples/plain-html/` can also be served by any static server as long as `../../dist` resolves
  to the SDK `dist` directory.
