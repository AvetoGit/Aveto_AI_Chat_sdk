# Chatbot Widget SDK

Framework-independent embeddable chatbot widget built from the existing React/TypeScript
chatbot UI. The React runtime is bundled inside the distributable, and the widget renders
inside an isolated Shadow DOM, so consumers can use plain HTML, Angular, Vue, Svelte, Next.js,
Nuxt, server-rendered pages, or React without installing React themselves.

## Features

- **Three integration methods**: script tag / ES module `ChatbotWidget.init()`, the
  `<ai-chatbot-widget>` custom element, and the optional React wrapper (`chatbot-widget-sdk/react`).
- **Bidirectional style isolation**: Shadow DOM with `:host { all: initial }`, scoped CSS, and
  CSS custom properties for theming/positioning/dimensions.
- **Existing functionality preserved**: streaming responses, suggestions, clarifying/consent
  choices, course cards, learning paths, lead capture (with optional browser-side encryption),
  feedback, transcript download, new chat, minimize/maximize, sound/voice/emoji, attachments,
  persistence, sessions, analytics and link-click tracking.
- **Configurable backend**: built-in REST/SSE adapter matching the existing protocol, declarative
  `apiConfig` HTTP integration, custom async `apiHandler`, simple `onMessage` callback, custom
  partial adapters, request/response mapping, and async auth hooks.
- **Lifecycle and events**: `init`, `destroy`, `open`, `close`, `toggle`, `updateConfig`,
  multiple independent instances/namespaces, DOM `CustomEvent`s and callbacks.
- **TypeScript first**: full declarations for ESM and React entry points, plus IIFE global bundle.

## Build and distribution

```bash
cd frontend/sdk
npm install
npm run typecheck
npm test
npm run build
```

`npm run build` runs asset generation (inlines CSS and launcher images), Vite library builds,
and `tsc` declaration emit. Output in `dist/`:

| File | Purpose |
| --- | --- |
| `dist/chatbot-widget.iife.js` | Standalone browser bundle exposing `window.ChatbotWidget`. React runtime included; no dependencies or CSS file required. |
| `dist/chatbot-widget.es.js` | ES module build with React runtime included. Imports register `<ai-chatbot-widget>` automatically. |
| `dist/react.es.js` | Optional React entry. Externalizes `react`, `react-dom`, `react-dom/client`, `react/jsx-runtime`; renders the same custom element. |
| `dist/types/index.d.ts`, `dist/types/react.d.ts` | TypeScript declarations. |
| `dist/*.map` | Source maps. |

Package exports (`package.json`):

```jsonc
{
  ".": { "types": "./dist/types/index.d.ts", "import": "./dist/chatbot-widget.es.js", "default": "./dist/chatbot-widget.es.js" },
  "./react": { "types": "./dist/types/react.d.ts", "import": "./dist/react.es.js", "default": "./dist/react.es.js" },
  "./dist/chatbot-widget.iife.js": "./dist/chatbot-widget.iife.js",
  "./dist/chatbot-widget.es.js": "./dist/chatbot-widget.es.js",
  "./dist/react.es.js": "./dist/react.es.js",
  "./package.json": "./package.json"
}
```

`react` and `react-dom` are optional peer dependencies (`>=18`). The main entry bundles its own
React copy; only `chatbot-widget-sdk/react` expects the host app's React.

### Publishing options

- **npm / private registry**: `npm pack` to inspect, then `npm publish` (add a registry or scope
  as needed). `files` limits the package to `dist` and this README.
- **CDN / direct hosting**: upload `dist/chatbot-widget.iife.js` (and any maps) to your CDN or
  static server and load it with a `<script src="...">` tag. Pin a versioned path for cache
  safety; no build step is needed on the consumer side.
- **GitHub dependency**: the SDK is published from
  `https://github.com/AvetoGit/Aveto_AI_Chat_sdk.git`. Install it with
  `npm install "git+https://github.com/AvetoGit/Aveto_AI_Chat_sdk.git#main"` (or add
  `"chatbot-widget-sdk": "git+https://github.com/AvetoGit/Aveto_AI_Chat_sdk.git#main"` to
  `package.json`). The repository root exposes the prebuilt `sdk/dist` files. The kept local
  copy in this project is for SDK development; consumer examples inside it use the built `dist`
  through `"chatbot-widget-sdk": "file:../.."`.

## Integration

### 1. Script tag / plain JavaScript

```html
<div id="chatbot-container"></div>
<script src="/path/to/chatbot-widget.iife.js"></script>
<script>
  const widget = ChatbotWidget.init({
    container: "#chatbot-container", // Element or selector; defaults to document.body
    config: {
      id: "support-widget",
      title: "Mento Demo",
      welcomeMessage: "Hello! How can I help?",
      endpoints: {
        chat: "https://api.example.com/api/chat-bot",
        session: "https://api.example.com/api/session",
        lead: "https://api.example.com/api/lead",
        feedback: "https://api.example.com/api/feedback",
        analytics: "https://api.example.com/api/events",
        linkClick: "https://api.example.com/api/link-click",
      },
      theme: { mode: "light", colors: { primary: "#0f766e" } },
      events: {
        onOpen: (detail) => console.log("opened", detail),
        onMessageReceived: (detail) => console.log("received", detail.message.content),
      },
    },
  });

  widget.open();
  widget.updateConfig({ position: "top-left", theme: { mode: "dark" } });
</script>
```

The global `ChatbotWidget` object exposes: `version`, `init(options)`, `destroy(id?)`,
`destroyAll()`, `open(id?)`, `close(id?)`, `toggle(id?)`, `updateConfig(patch)` /
`updateConfig(id, patch)`, `getInstance(id?)`, `listInstances()`, `defineChatbotElement(tagName?)`,
`elementTag` (`"ai-chatbot-widget"`).

The instance handle returned by `init({ container, config })` exposes: `id`, `element`,
`open()`, `close()`, `toggle()`, `updateConfig(patch)`, `destroy()`, `getConfig()`, `isOpen()`.

### 2. ES module / Angular, Vue, Svelte, etc.

```js
import { init } from "chatbot-widget-sdk";
import "chatbot-widget-sdk"; // importing also auto-registers <ai-chatbot-widget> in the browser

const widget = init({
  container: document.querySelector("#widget-root"),
  config: { id: "app-widget", endpoints: { chat: "/api/chat-bot" } },
});
```

The consuming app does **not** need React. If your framework compiles unknown tags strictly
(e.g. Vue), either use the `init()` API or register `ai-chatbot-widget` as a custom element.

### 3. Web Component `<ai-chatbot-widget>`

```html
<script src="/path/to/chatbot-widget.iife.js"></script>
<ai-chatbot-widget
  id="my-widget"
  title="Mento Demo"
  welcome-message="Hello!"
  position="bottom-right"
  theme-mode="light"
  endpoint-chat="/api/chat-bot"
  storage-namespace="my-widget"
></ai-chatbot-widget>
<script>
  const el = document.querySelector("#my-widget");
  // Complex config is passed via the JS property.
  el.config = {
    id: "my-widget",
    endpoints: { chat: "/api/chat-bot", session: "/api/session" },
    theme: { colors: { primary: "#7c3aed" } },
    events: { onMessageReceived: (detail) => console.log(detail.message) },
  };
  el.addEventListener("chatbot:open", (event) => console.log("opened", event.detail));
  el.addEventListener("chatbot:message-received", (event) => console.log(event.detail.message));
  el.open();
</script>
```

Element API: `config` (getter/setter, complex config), `instanceIdValue`, `open()`, `close()`,
`toggle()`, `updateConfig(patch)`, `destroy()`, `getConfig()`, `isOpen()`.

Observed attributes (camelCase config fields are mapped to kebab-case; booleans accept
`true/false/1/0/yes/no/on/off` or an empty attribute as true):

`instance-id`, `title`, `subtitle`, `welcome-message`, `placeholder`, `api-url`, `bot-id`, `logo-url`,
`position`, `theme`, `theme-mode`, `initial-open`, `width`, `height`, `compact-width`,
`compact-height`, `z-index`, `font-family`, `brand-name`, `organization`, `tagline`,
`welcome-title`, `description`, `footer`, `logo-text`, `user-label`, `assistant-label`,
`privacy-policy-url`, `launcher-enabled`, `launcher-aria-label`, `launcher-tooltip`,
`launcher-image-url`, `launcher-hover-image-url`, `help-tip-enabled`, `help-tip-title`,
`help-tip-text`, `help-tip-duration-ms`, `help-tip-once`, `features-attachments`,
`features-emoji-picker`, `features-voice-input`, `features-sound`, `features-feedback`,
`features-lead-capture`, `features-download-transcript`, `features-new-chat`,
`features-minimize`, `features-persistence`, `features-sessions`, `features-link-click-tracking`,
`max-length`, `max-history-messages`, `max-content-length`, `endpoint-chat`, `endpoint-session`,
`endpoint-lead`, `endpoint-feedback`, `endpoint-analytics`, `endpoint-link-click`,
`file-attachments-accept`, `file-attachments-max-size`, `analytics-enabled`, `storage-namespace`,
`lead-encryption-public-key`, `approved-link-domains` (comma-separated), `custom-css`.

Attribute changes after mount re-resolve and replace the widget configuration. Complex options
(`events`, `adapter`, `apiConfig`, `apiHandler`, `onMessage`, `mapping`, `topics`, `welcome.starters`, `launcher.helpTip`
subfields not listed above, `theme.colors`, `theme.cssVariables`, `auth`, etc.) must be passed via
the `config` property or `ChatbotWidget.init`.

### 4. React wrapper (`chatbot-widget-sdk/react`)

```tsx
"use client";
import { useRef } from "react";
import ChatbotWidgetReact, {
  type ChatbotWidgetReactHandle,
} from "chatbot-widget-sdk/react";

export default function SupportChat() {
  const ref = useRef<ChatbotWidgetReactHandle>(null);
  return (
    <>
      <button onClick={() => ref.current?.open()}>Open chat</button>
      <ChatbotWidgetReact
        ref={ref}
        id="support-widget"
        config={{
          id: "support-widget",
          title: "Mento",
          endpoints: { chat: "/api/chat-bot" },
          theme: { mode: "light", colors: { primary: "#0f766e" } },
        }}
        onMessageReceived={(detail) => console.log(detail.message.content)}
        onError={(detail) => console.error(detail)}
      />
    </>
  );
}
```

The wrapper renders the same `<ai-chatbot-widget>` custom element (no duplicate UI), accepts
`config`, `id`, `className`, `style`, and all event callbacks as props (`onOpen`, `onClose`,
`onMessageSent`, `onMessageReceived`, `onConversationStarted`, `onConversationEnded`, `onError`).
Props take precedence over `config.events`. The exposed ref handle has `open()`, `close()`,
`toggle()`, `updateConfig(patch)`, `destroy()`, `getConfig()`, `isOpen()`, `getElement()`.
Unmounting the component destroys the widget and cleans up listeners.

## Lifecycle and events

- `open()` / `close()` / `toggle()` update state and emit events.
- `updateConfig(patch)` deep-merges the patch onto the current resolved config (its `id` is
  preserved). It can be called with partial nested config.
- `destroy()` removes the custom element from the DOM, unmounts the internal React root, removes
  event listeners and media-query listeners, clears applied host style variables and registry
  entry. `destroyAll()` destroys all script-API instances. Safe to call multiple times.
- Multiple instances are supported. Use a unique `id` and `storage.namespace` (and optionally
  `approvedLinkDomains`/endpoints) per instance so messages, sessions and visitor IDs stay
  isolated. Calling module-level `open()`/`updateConfig(patch)` etc. without an id targets the
  most recently created script-API instance; pass an id to be explicit.

Events are delivered both as callbacks (`config.events.onOpen`, etc.) and as bubbling, composed
DOM `CustomEvent`s dispatched on the host element (`chatbot:open`, `chatbot:close`,
`chatbot:message-sent`, `chatbot:message-received`, `chatbot:conversation-started`,
`chatbot:conversation-ended`, `chatbot:error`; helpers `widgetDomEventName(event)` and
`WIDGET_DOM_EVENT_PREFIX = "chatbot"` are exported).

Event detail shapes (all include `instanceId`):

- `open` / `close`: `{ instanceId }`.
- `message-sent`: `{ instanceId, message: { id, role: "user", content, timestamp }, via: "input" | "suggestion" | "clarify" | "consent" }`.
- `message-received`: `{ instanceId, message: { id, role: "assistant", content, timestamp, suggestions?, courses?, clarify?, consent?, path? }, conversationId? }`.
- `conversation-started`: `{ instanceId, conversationId }`.
- `conversation-ended`: `{ instanceId, conversationId }`.
- `error`: `{ instanceId, error, message, source: "chat" | "lead" | "feedback" | "session" | "adapter" | "unknown" }`.

## Configuration reference

All fields are optional; defaults preserve the existing Mento experience. `DEFAULT_CONFIG` and
`resolveConfig`/`updateResolvedConfig` are exported for programmatic use.

### Core

| Field | Default | Description |
| --- | --- | --- |
| `id` | `"default"` (element/init generate one if omitted) | Instance identifier used in events/DOM id/fallback. |
| `title` | `"Mento"` | Assistant title; also fallback `branding.brandName`. |
| `subtitle` | `"AI Training Advisor · Online"` | Header status line. |
| `welcomeMessage` | `"Welcome to Management Concepts! I'm Mento, your AI training assistant."` | Shorthand for `welcome.message`. |
| `placeholder` | `"Type your message..."` | Composer placeholder. |
| `apiUrl` | — | Shorthand for `endpoints.chat`. |
| `botId` | falls back to `id` | Identifier exposed to API templates as `{{botId}}`. |
| `apiConfig` | — | Declarative direct HTTP API integration (Approach 1). |
| `apiHandler` | — | Custom async API handler function (Approach 2). |
| `logoUrl` | — | Shorthand for `branding.logoUrl`. |
| `position` | `"bottom-right"` | `"bottom-right" \| "bottom-left" \| "top-right" \| "top-left"`. |
| `initialOpen` | `false` | Open the chat window on init. |
| `zIndex` | — | Sets `--mento-z-index` on host. |
| `maxHistoryMessages` | `40` | Maximum history turns sent to the backend. |
| `maxContentLength` | `4000` | Maximum characters per message sent to backend. |
| `customCss` | — | Extra CSS appended to the Shadow DOM stylesheet. |
| `approvedLinkDomains` | `["managementconcepts.com"]` | Domains allowed for assistant-rendered HTTPS links (subdomains included; no userinfo/port). `mailto:` addresses without query/headers are also allowed. |
| `leadEncryptionPublicKey` | — | Base64 SPKI RSA public key for encrypting lead payloads (safe to expose; never a private key). |
| `storage.namespace` | `"default"` | Namespace for localStorage/sessionStorage keys; `"default"` preserves legacy keys (`chat_messages`, `mc_conversation_id`, `chat_storage_update`, `chat:local-update`, `mc_visitor_id`). |

### `theme`

`theme` may be a string shorthand (`"light" | "dark" | "auto"`) or an object:
`mode` (`"light"` default, `"dark"`, `"auto"` follows `prefers-color-scheme`), `colors` (partial
`ThemeColors`), `cssVariables` (arbitrary `Record<string,string>`), `fontFamily` (CSS font stack;
defaults to Source Sans 3 with system fallbacks).

`ThemeColors` keys map to CSS variables on the host element:

| Key | CSS variable | Key | CSS variable |
| --- | --- | --- | --- |
| `primary` | `--mento-primary` | `primaryHover` | `--mento-primary-hover` |
| `background` | `--mento-background` | `assistantBubble` | `--mento-assistant-bubble` |
| `userBubble` | `--mento-user-bubble` | `textPrimary` | `--mento-text-primary` |
| `textSecondary` | `--mento-text-secondary` | `border` | `--mento-border` |
| `success` | `--mento-success` | `welcomeBg` | `--mento-welcome-bg` |
| `welcomeText` | `--mento-welcome-text` | `inputBg` | `--mento-input-bg` |
| `linkSecondary` | `--mento-link-secondary` | | |

Other host variables: `--mento-widget-width`, `--mento-widget-height`,
`--mento-compact-width`, `--mento-compact-height`, `--mento-z-index`, `--mento-font-family`.
`cssVariables` keys may be written with or without `--`; names without a prefix are normalized to
`--mento-<name>` (e.g. `radius` → `--mento-radius`, `--my-token` stays as-is).

### `dimensions`

`width` `700px`, `height` `790px`, `compactWidth` `400px`, `compactHeight` `790px`. Numbers are
treated as pixels; strings are used as CSS lengths.

### `branding`

Defaults: `organization` `"Management Concepts"`, `brandName` `"Mento"` (defaults to `title` when
unset; validate whether you want brand name overridden), `tagline` `"by Management Concepts"`,
`welcomeTitle` `"Welcome to Management Concepts"`, `description` (assistant intro text), `footer`
`"Powered by Management Concepts"`, `logoText` `"M"`, `logoUrl` (optional image/data URL),
`userLabel` `"You"`, `assistantLabel` `"Mento"`, `privacyPolicyUrl`
`"https://www.managementconcepts.com/privacy-policy/"`.

### `welcome`

`message` (alias `welcomeMessage`), `intro`, `exploreHeading` `"What would you like to explore?"`,
`starters` (three default starter prompts; set `[]` to hide the welcome screen). `topics` defaults
to the four training/resources/account/support topic cards (`id`, `title`, optional Lucide icon
name, `message`).

### `launcher`

`enabled` `true`, `ariaLabel` `"Open chat"`, `tooltip` `"Mento AI Assistant"`, `imageUrl` /
`hoverImageUrl` (bundled assistant images; can be overridden with URLs/data URLs), `helpTip`
accepts boolean shorthand or `{ enabled: true, title: "Need help?", text: "Chat with Mento for
quick answers and assistance.", durationMs: 4000, oncePerBrowser: false }`.

### `features`

Defaults: `attachments` `false`, `emojiPicker` `true`, `voiceInput` `true`, `sound` `true`,
`feedback` `true`, `leadCapture` `true`, `downloadTranscript` `true`, `newChat` `true`,
`minimize` `true`, `persistence` `true`, `sessions` `true`, `linkClickTracking` `true`,
`maxLength` `10000`.

Setting `apiHandler`, `apiConfig`, `onMessage` or `adapter.streamChat` automatically disables
`features.sessions` unless `sessions` is explicitly set. `fileAttachments` configures `enabled`
(alias for `features.attachments`), `accept` (file input accept string), `maxSizeBytes`, and
`onAttach(file)`.

### `endpoints`, `auth`, `analytics`, `errors`

- `endpoints` defaults: `chat` `/api/chat-bot`, `session` `/api/session`, `lead` `/api/lead`,
  `feedback` `/api/feedback`, `analytics` `/api/events`, `linkClick` `/api/link-click`.
- `auth`: `token` (static; avoid in production), `getToken()` (sync/async, called per request),
  `header` `"Authorization"`, `scheme` `"Bearer"` (set `""` for raw token), `headers`
  (object or async provider merged into every request), `credentials` `"same-origin"`.
  **Never expose permanent secrets or API keys in browser-side configuration.** Use short-lived
  tokens from your own session endpoint via `getToken`, same-origin cookies/credentials, or a
  server-side proxy. The browser widget cannot keep secrets confidential.
- `analytics`: `enabled` `true`, `endpoint` (defaults to `endpoints.analytics`), `onEvent(name,
  params)` callback. Events carry flat primitive params only; message bodies/PII are never
  included. Visitor ID is stored per namespace in localStorage; analytics delivery is best-effort
  (`sendBeacon` when no auth config, otherwise `fetch`).
- `errors`: `connectionMessage`, `sessionEndedMessage` (HTTP 409 rotates to a new session),
  `interruptedSuffix` (appended when a stream fails after partial output).

## Backend independence

### Flexible API integration (three approaches)

All three approaches share the same message flow, response normalization, error handling and
conversation-id propagation. The widget UI does not know which approach is used.

**Common response interface**

Every custom API response is normalized to `ChatbotApiResponse`:

```ts
interface ChatbotApiResponse {
  message: string;
  conversationId: string | null;
  metadata: Record<string, unknown>;
}
```

`normalizeApiResponse(raw)` is exported for reuse. It accepts a plain string, the standard
`{ message, conversationId, metadata }` shape, common text aliases (`reply`, `content`, `answer`,
`text`, `response`, `output`, `botMessage`), nested `message.content`, OpenAI-style
`choices[0].message.content`, and conversation aliases (`conversation_id`, `sessionId`,
`session_id`). Returned `conversationId` values are adopted for subsequent turns and emit
`conversation-started`.

**Approach 1 — declarative `apiConfig` (direct HTTP API)**

Best for browser-accessible JSON/SSE APIs or your own same-origin proxy. No separate backend
wrapper code is required. Responses with `Content-Type: text/event-stream` are parsed using the
built-in SSE protocol (`status`, `token`, `suggestions`, `clarify`, `consent`, `path`, `courses`,
`show_lead_form`, `error`, `done`) and streamed to the UI; JSON responses are normalized or passed
through `mapResponse`.

```js
ChatbotWidget.init({
  config: {
    botId: "123",
    apiConfig: {
      url: "https://api.example.com/chat",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: {
        message: "{{message}}",
        conversationId: "{{conversationId}}",
        history: "{{history}}",
      },
      timeoutMs: 15000,
      mapResponse: (data) => ({
        message: data.reply,
        conversationId: data.conversationId,
        metadata: data.meta,
      }),
    },
  },
});
```

`apiConfig` options:

| Option | Description |
| --- | --- |
| `url` | Required. Absolute `http(s)` URL or same-origin path starting with `/` (e.g. `/api/chat`). Protocol-relative URLs, userinfo, fragments, whitespace/control characters and non-HTTP schemes are rejected. URLs support templating. |
| `method` | `GET`, `POST` (default), `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`. |
| `headers` | Template-resolved header object, or sync/async function returning headers. |
| `auth` | Same `AuthConfig` shape as widget-level `auth`; merged over widget `auth`. Supports `token`, async `getToken()`, `header`, `scheme`, `headers`, `credentials`. |
| `body` | Dynamic request body (object/array/string). Defaults to `{ message, messages, conversationId?, metadata? }`. For `GET`/`HEAD`, object body/query values are appended as query parameters. |
| `query` | Extra query parameters appended to the URL (template-resolved; arrays repeat the key). |
| `timeoutMs` | Request timeout in milliseconds (positive finite number, default `30000`). |
| `credentials` | `fetch` credentials mode (`same-origin`, `include`, `omit`); defaults to `auth.credentials` or `same-origin`. |
| `mapResponse` | Optional sync/async mapper `(data, context) => commonResponseOrSupportedShape`. `context` includes `message`, `conversationId`, `history`, `messages`, `metadata`, `botId`, `request`, `signal`. |

Template strings support `{{message}}`, `{{userMessage}}`, `{{conversationId}}`,
`{{conversation_id}}`, `{{history}}`, `{{messages}}`, `{{uiMessages}}`, `{{metadata}}`,
`{{botId}}` and dotted metadata paths such as `{{metadata.page_url}}`. An exact placeholder
returns the raw value type (array/object/number/null); embedded placeholders stringify. URL
placeholders are URL-encoded. Template values come from the user's message and conversation
context on every request.

**Approach 2 — custom `apiHandler` function**

Use when you need custom logic, a different SDK, or an API response shape that is easier to
transform in code:

```js
ChatbotWidget.init({
  config: {
    apiHandler: async (message, context) => {
      const response = await fetch("https://api.example.com/chat", {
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
        message: data.reply,
        conversationId: data.conversationId,
        metadata: data.meta,
      };
    },
  },
});
```

`apiHandler(message, context)` is called on every user message. `context` contains `message`,
`history` (trimmed conversation turns), `messages` (full UI message list), `conversationId`,
`metadata`, `botId`, `request`, `signal` and `handlers` (`onToken`, structured handlers,
`onResponse`). The handler may return a string, a common response object or any supported shape;
it may also stream through `context.handlers.onToken` and return `undefined`. Empty responses
throw `"Empty response from assistant"`. Errors thrown by the handler propagate to the widget's
error flow; the abort signal is forwarded.

**Approach 3 — backend proxy (confidential credentials)**

When the upstream API requires secret keys or credentials that must not ship in browser
JavaScript, point `apiConfig` at your own backend route. The SDK sends the message and
conversation context and processes the returned common response, while your server adds secrets
and proxies upstream:

```js
ChatbotWidget.init({
  config: {
    // Same-origin route on your server: it injects the secret API key,
    // calls the upstream API, and returns { message, conversationId?, metadata? }.
    apiConfig: {
      url: "/api/chat-proxy",
      method: "POST",
      body: {
        message: "{{message}}",
        conversationId: "{{conversationId}}",
        history: "{{history}}",
        metadata: "{{metadata}}",
      },
      timeoutMs: 30000,
    },
  },
});
```

You can also use the built-in REST protocol (`endpoints.chat`, default `/api/chat-bot`) with a
same-origin backend proxy, or override only chat via `adapter.streamChat` / `onMessage`. Because
same-origin proxy calls do not need cross-origin access, they avoid CORS and keep cookies
`same-origin`. For direct browser calls, the upstream API must permit browser access (CORS and
public/non-confidential auth only).

**Precedence, sessions and errors**

- Chat precedence: `apiHandler` > `apiConfig` > `onMessage` > `adapter.streamChat` > built-in
  REST. Other adapter methods (`submitLead`, feedback, analytics, etc.) still use
  `config.adapter` overrides then REST defaults.
- Any custom chat mode auto-disables `features.sessions` unless `features.sessions` is explicitly
  set to `true`.
- Non-2xx responses throw `ChatHttpError(status, message)` using `error`/`detail`/`message` from
  the response body when available.
- Timeouts abort the request and throw a clear timeout error. Network/CORS `TypeError` failures
  are surfaced with a message mentioning URL, network and CORS configuration.
- Request headers (including auth tokens) are never logged. Error messages contain only parsed
  body text (truncated), never request headers.

### Built-in REST adapter protocol

`createRestAdapter({ config })` implements the existing backend contract. Every method can be
overridden or omitted through `config.adapter`; omitted methods fall back to REST.

- **Chat `POST endpoints.chat`** with JSON body `{ messages, conversation_id?, metadata? }`.
  `messages` are `{ role, content, client_message_id?, courses? }` (greeting/empty messages
  excluded; `maxHistoryMessages` applied). Response may be:
  - `text/event-stream` SSE with `data: <JSON>` events separated by blank lines. Supported event
    types: `status` (`text`), `token` (`text`), `suggestions` (`items`), `clarify` (`question`,
    `options`, optional `binary`), `consent` (`question`, `yes`, `no`), `path` (`title`,
    `summary`, `steps`, `alts`), `courses` (`items`), `done`, `show_lead_form`, `error`
    (`message`). A trailing event without a final blank line is flushed.
  - JSON (`application/json`) with `events: [...]` or a text field in `content`, `reply`,
    `answer`, `text`, or `message`.
  Non-2xx status throws `ChatHttpError(status, ...)`; empty answers are treated as errors.

- **Sessions**: `POST endpoints.session` with `{ metadata }` → `{ session_id }` (cookies are
  `same-origin`; the id is stored in sessionStorage per namespace, never a token). Restore:
  `GET <session>/<encoded id>/history`; end: `POST <session>/<encoded id>/end`. Session failures
  are non-fatal; chat still works without persisted transcripts.
- **Lead `POST endpoints.lead`** with the lead payload (`fullname`, `email`, `organization?`,
  `phone_number?`, `chat_summary?`, `conversation_id?`, `consent`), JSON response `{ saved,
  message? }`. When `leadEncryptionPublicKey` is configured and Web Crypto is available, the body
  becomes `{ encrypted_lead: { v: 1, alg: "RSA-OAEP-256+A256GCM", key, iv, data } }` (base64
  wrapped AES-256-GCM key via RSA-OAEP-SHA256). If encryption is unavailable, plaintext is sent
  with a warning; backends that require encryption should reject plaintext.
- **Feedback `POST endpoints.feedback`** with `{ conversation_id, message_sequence?, helpful,
  comment? }` → `{ saved }`.
- **Analytics/link click `POST endpoints.analytics` / `endpoints.linkClick`**; link click payload
  contains `conversation_id`, `url`, `label?`, `source`, `page_path?`, `message_sequence?`;
  URLs/labels are truncated.

`RestMapping` hooks: `buildRequestBody(request)`, `parseEvent(data: string)` (return a normalized
event, array, or `null` to ignore), and `parseResponse(data)` (return text, normalized events,
or `null` for default shape detection). `normalizeStreamEvent`, `parseDefaultSseEvent` and
`createRestAdapter` are exported for custom adapters. A custom `adapter.streamChat` receives a
`ChatRequest` (`messages`, `uiMessages`, `userMessage`, `conversationId?`, `metadata?`) and
`StreamHandlers` (`onToken` required; optional `onStatus`, `onSuggestions`, `onClarify`,
`onConsent`, `onPath`, `onCourses`, `onShowLeadForm`) plus an `AbortSignal`; it must return the
final answer string.

### Simple `onMessage` callback

```js
const widget = ChatbotWidget.init({
  config: {
    id: "custom",
    onMessage: async ({ message, history, signal, handlers }) => {
      // Option A: stream manually through handlers.onToken / structured handlers
      handlers.onToken("Hello ");
      handlers.onToken(`you said: ${message}`);
      handlers.onSuggestions?.(["Tell me more"]);
      // Option B: return a string (emitted through onToken if nothing was streamed)
      // return "Hello " + message;
    },
  },
});
```

`apiHandler` and `apiConfig` take precedence over `onMessage`; `onMessage` takes precedence over
`adapter.streamChat`. Because custom chat implies a custom backend, sessions are disabled
automatically unless `features.sessions` is explicitly set.

### Security notes

- No API URLs or credentials are hardcoded; all endpoints/auth are consumer-configurable. Default
  endpoints are relative paths.
- Never put permanent secrets in browser config. Use `getToken` for short-lived tokens, cookies or
  a same-origin backend proxy.
- Assistant-rendered links are restricted to `approvedLinkDomains` (HTTPS only, no userinfo,
  ports or lookalike hosts); others render as text. `isApprovedLinkHref`, `isApprovedHttpsUrl`,
  `isSafeMailto`, `isCourseUrl`, `courseLabelFor` are exported.
- Lead encryption key must be a public key; the private key stays on the server.
- `customCss` is injected into the widget's Shadow DOM stylesheet; treat it as code and only pass
  trusted values.

## Styling isolation and theming

The custom element creates an open Shadow DOM with a `<style>` containing the widget CSS and a
mount container; React renders inside it. A `:host { all: initial; ... }` reset prevents host page
styles from leaking in, and Shadow DOM prevents widget styles from leaking out. Host page CSS
cannot restyle widget internals; customize via `theme.colors`, `theme.cssVariables`,
`theme.fontFamily`, `customCss`, `dimensions`, `position` and `zIndex`. CSS and launcher images are
inlined into the JS bundles, so there is no separate CSS asset to load. `theme.mode: "auto"`
follows `prefers-color-scheme` and cleans up its media-query listener on destroy.

## TypeScript and exported helpers

`chatbot-widget-sdk` exports all public types (`ChatbotWidgetConfig`, `ResolvedChatbotConfig`,
`ThemeConfig`, `BrandingConfig`, `EventsConfig`, event detail types, `ChatAdapter`,
`ChatAdapterPartial`, `ChatRequest`, `StreamHandlers`, `MessageHandler`, `RestMapping`,
`ApiConfig`, `ApiHeaders`, `ApiRequestContext`, `ApiHandler`, `ApiHandlerContext`,
`ChatbotApiResponse`, `NormalizedStreamEvent`, `InitWidgetOptions`, `ChatbotWidgetInstance`,
etc.) plus runtime helpers: `init`, `destroy`, `destroyAll`, `open`, `close`, `toggle`, `updateConfig`, `getInstance`,
`listInstances`, `defineChatbotElement`, `ChatbotWidgetElement`, `CHATBOT_ELEMENT_TAG`,
`WidgetController`, `DEFAULT_CONFIG`, `resolveConfig`, `updateResolvedConfig`, `deepMerge`,
`WidgetContext`, `WidgetProvider`, `useWidget`, `widgetDomEventName`, `WIDGET_DOM_EVENT_PREFIX`,
`encryptLeadPayload`, approved-link helpers, protocol helpers, `createRestAdapter`,
`resolveAdapter`, `normalizeApiResponse`, `resolveApiTemplate`, `DEFAULT_API_TIMEOUT_MS`,
`buildHistory`, `createMessage`, `storedMessageSequence`, `storedConversationId`, `splitReply`,
`CHAT_ERROR_MESSAGE`. `chatbot-widget-sdk/react` exports default/named `ChatbotWidgetReact`,
`ChatbotWidgetReactHandle`, `ChatbotWidgetReactProps` and re-exports config/event types.

## Limitations and recommendations

- Browser support requires Custom Elements v1, Shadow DOM, `fetch` with streamed bodies
  (`ReadableStream`), and `CustomEvent`. Lead encryption additionally needs Web Crypto
  (`crypto.subtle`, secure context); voice input depends on the Web Speech API.
- The standalone bundles include React and all icons/emoji picker (~1.17 MB raw / ~360 KB gzip
  for the ESM build; ~890 KB raw / ~331 KB gzip for IIFE). For React hosts, prefer the
  `chatbot-widget-sdk/react` entry if you want to share the host React runtime; it still bundles
  widget styles/icons (~831 KB raw / ~277 KB gzip).
- `onMessage`/custom adapters are responsible for their own request formatting, error handling,
  and streaming semantics; return a non-empty string or emit tokens via `handlers.onToken`.
  `apiConfig` and `apiHandler` handle JSON/SSE response normalization, timeout/abort, HTTP
  errors and conversation-id propagation for you.
- Direct `apiConfig`/`apiHandler` requests are subject to browser CORS; use the backend proxy
  approach for confidential credentials or upstream APIs that do not allow browser access.
- Default storage keys are shared on `"default"` namespace for backwards compatibility; set a
  unique `storage.namespace` for multiple widgets or multi-tenant pages.
- See `examples/` for runnable plain HTML, React, Vue, Angular, API-integration and
  backend-rendered HTML demos against a dependency-free mock backend. Run
  `npm run validate:api` (after `npm run build`) for the end-to-end reference validation matrix
  covering `apiConfig`, `apiHandler`, backend proxy, REST/SSE, `onMessage` and custom adapters.
