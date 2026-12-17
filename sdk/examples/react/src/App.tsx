import { useCallback, useRef, useState } from "react";
import ChatbotWidgetReact, {
  type ChatbotWidgetReactHandle,
  type ChatbotWidgetConfig,
  type WidgetMessageReceivedDetail,
  type WidgetMessageSentDetail,
  type WidgetOpenEventDetail,
  type WidgetCloseEventDetail,
  type WidgetErrorDetail,
} from "chatbot-widget-sdk/react";

const apiBase = (new URLSearchParams(window.location.search).get("api") || "http://localhost:8787").replace(/\/$/, "");

const widgetConfig: ChatbotWidgetConfig = {
  id: "react-example",
  title: "Mento Demo",
  subtitle: "React Wrapper · Online",
  welcomeMessage: "Hello from the React example! Ask me about leadership training.",
  placeholder: "Ask a question...",
  position: "bottom-right",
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
      primary: "#7c3aed",
      primaryHover: "#6d28d9",
      userBubble: "#7c3aed",
    },
  },
  branding: {
    organization: "Demo Organization",
    brandName: "Mento Demo",
    logoText: "D",
  },
  analytics: { enabled: true },
};

export default function App() {
  const widgetRef = useRef<ChatbotWidgetReactHandle>(null);
  const [mounted, setMounted] = useState(true);
  const [logs, setLogs] = useState<string[]>([]);

  const log = useCallback((message: string, detail?: unknown) => {
    const suffix = detail === undefined ? "" : ` ${JSON.stringify(detail)}`;
    setLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${message}${suffix}`, ...prev].slice(0, 40));
  }, []);

  const handleSent = useCallback(
    (detail: WidgetMessageSentDetail) => log("message sent", { content: detail.message.content, via: detail.via }),
    [log]
  );
  const handleReceived = useCallback(
    (detail: WidgetMessageReceivedDetail) => log("message received", { content: detail.message.content }),
    [log]
  );
  const handleOpen = useCallback((detail: WidgetOpenEventDetail) => log("widget opened", detail), [log]);
  const handleClose = useCallback((detail: WidgetCloseEventDetail) => log("widget closed", detail), [log]);
  const handleError = useCallback(
    (detail: WidgetErrorDetail) => log("error", { message: detail.message, source: detail.source }),
    [log]
  );

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "48px 24px", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ background: "#fff", borderRadius: 12, padding: 24, boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)" }}>
        <h1>React Example</h1>
        <p>
          Imports <code>ChatbotWidgetReact</code> from <code>chatbot-widget-sdk/react</code>. The wrapper renders
          the same Web Component under the hood, so the host app needs nothing beyond React. Start the mock
          backend first: <code>node ../mock-backend.mjs</code>.
        </p>
        <div>
          <button type="button" onClick={() => widgetRef.current?.open()}>Open</button>{" "}
          <button type="button" onClick={() => widgetRef.current?.close()}>Close</button>{" "}
          <button type="button" onClick={() => widgetRef.current?.toggle()}>Toggle</button>{" "}
          <button
            type="button"
            onClick={() => {
              widgetRef.current?.updateConfig({
                position: "top-left",
                title: "Updated React Demo",
                branding: { brandName: "Updated React Demo" },
                theme: { mode: "dark", colors: { primary: "#f97316", primaryHover: "#ea580c" } },
              });
              log("config updated: top-left, dark theme, orange primary");
            }}
          >
            Update Config
          </button>{" "}
          <button type="button" onClick={() => setMounted((value) => !value)}>
            {mounted ? "Unmount Widget" : "Mount Widget"}
          </button>
        </div>
        <h2>Event log</h2>
        <pre
          style={{
            background: "#0f172a",
            color: "#ddd6fe",
            padding: 16,
            borderRadius: 8,
            maxHeight: 260,
            overflow: "auto",
            whiteSpace: "pre-wrap",
            fontSize: 13,
          }}
        >
          {logs.join("\n") || "Interact with the widget to see events."}
        </pre>
      </div>

      {mounted && (
        <ChatbotWidgetReact
          ref={widgetRef}
          id="react-example-element"
          config={widgetConfig}
          onOpen={handleOpen}
          onClose={handleClose}
          onMessageSent={handleSent}
          onMessageReceived={handleReceived}
          onError={handleError}
          onConversationStarted={(detail) => log("conversation started", detail)}
        />
      )}
    </main>
  );
}
