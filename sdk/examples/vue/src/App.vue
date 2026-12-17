<template>
  <main class="page">
    <section class="card">
      <h1>Vue Example</h1>
      <p>
        Uses the <code>&lt;ai-chatbot-widget&gt;</code> custom element directly in a Vue template. Simple options
        are passed as attributes; complex options are assigned through the JS <code>config</code> property, and
        lifecycle methods are called on the element ref. Start the mock backend first:
        <code>node ../mock-backend.mjs</code>.
      </p>
      <div class="actions">
        <button type="button" @click="openWidget">Open</button>
        <button type="button" @click="closeWidget">Close</button>
        <button type="button" @click="toggleWidget">Toggle</button>
        <button type="button" @click="updateTheme">Update Config</button>
      </div>
      <h2>Event log</h2>
      <pre>{{ logs.join("\n") || "Interact with the widget to see events." }}</pre>
    </section>

    <ai-chatbot-widget
      ref="widgetEl"
      id="vue-example"
      title="Mento Demo"
      subtitle="Vue Custom Element · Online"
      position="bottom-right"
      theme-mode="light"
      storage-namespace="vue-example"
    />
  </main>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";

const widgetEl = ref(null);
const logs = ref([]);

function log(message, detail) {
  const suffix = detail === undefined ? "" : ` ${JSON.stringify(detail)}`;
  logs.value = [`[${new Date().toLocaleTimeString()}] ${message}${suffix}`, ...logs.value].slice(0, 40);
}

const listeners = [];

function listen(eventName, handler) {
  const el = widgetEl.value;
  if (!el) return;
  el.addEventListener(eventName, handler);
  listeners.push([eventName, handler]);
}

onMounted(() => {
  const el = widgetEl.value;
  const apiBase = (new URLSearchParams(window.location.search).get("api") || "http://localhost:8787").replace(/\/$/, "");

  // Complex configuration is passed through the element's `config` property.
  el.config = {
    id: "vue-example",
    title: "Mento Demo",
    subtitle: "Vue Custom Element · Online",
    welcomeMessage: "Hello from the Vue example! Ask me about leadership training.",
    placeholder: "Ask a question...",
    position: "bottom-right",
    storage: { namespace: "vue-example" },
    endpoints: {
      chat: `${apiBase}/api/chat-bot`,
      session: `${apiBase}/api/session`,
      lead: `${apiBase}/api/lead`,
      feedback: `${apiBase}/api/feedback`,
      analytics: `${apiBase}/api/events`,
      linkClick: `${apiBase}/api/link-click`,
    },
    theme: {
      mode: "light",
      colors: {
        primary: "#0891b2",
        primaryHover: "#0e7490",
        userBubble: "#0891b2",
      },
    },
    branding: {
      organization: "Demo Organization",
      brandName: "Mento Demo",
      logoText: "D",
    },
    analytics: { enabled: true },
    events: {
      onMessageSent: (detail) => log("message sent", { content: detail.message.content, via: detail.via }),
      onMessageReceived: (detail) => log("message received", { content: detail.message.content }),
      onError: (detail) => log("error", { message: detail.message, source: detail.source }),
      onConversationStarted: (detail) => log("conversation started", detail),
    },
  };

  // Custom events are standard DOM events (bubbling + composed).
  listen("chatbot:open", (event) => log("widget opened", event.detail));
  listen("chatbot:close", (event) => log("widget closed", event.detail));
  log("widget configured");
});

onBeforeUnmount(() => {
  const el = widgetEl.value;
  if (!el) return;
  for (const [eventName, handler] of listeners) el.removeEventListener(eventName, handler);
  el.destroy();
});

function openWidget() {
  widgetEl.value?.open();
}
function closeWidget() {
  widgetEl.value?.close();
}
function toggleWidget() {
  widgetEl.value?.toggle();
}
function updateTheme() {
  widgetEl.value?.updateConfig({
    position: "top-left",
    title: "Updated Vue Demo",
    branding: { brandName: "Updated Vue Demo" },
    theme: { mode: "dark", colors: { primary: "#f97316", primaryHover: "#ea580c" } },
  });
  log("config updated: top-left, dark theme, orange primary");
}
</script>

<style>
body {
  margin: 0;
  font-family: system-ui, sans-serif;
  background: #ecfeff;
  color: #164e63;
}
.page {
  max-width: 720px;
  margin: 0 auto;
  padding: 48px 24px;
}
.card {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  box-shadow: 0 8px 24px rgba(8, 145, 178, 0.14);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
button {
  padding: 8px 14px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}
pre {
  background: #0f172a;
  color: #a5f3fc;
  padding: 16px;
  border-radius: 8px;
  max-height: 260px;
  overflow: auto;
  white-space: pre-wrap;
  font-size: 13px;
}
</style>
