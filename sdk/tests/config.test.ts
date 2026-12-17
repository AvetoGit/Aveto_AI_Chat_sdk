import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONFIG } from "../src/config/defaults";
import { deepMerge, resolveConfig, updateResolvedConfig } from "../src/config/resolve";
import { widgetDomEventName } from "../src/config/types";

describe("config resolution", () => {
  it("provides sensible defaults matching the existing widget", () => {
    expect(DEFAULT_CONFIG.title).toBe("Mento");
    expect(DEFAULT_CONFIG.endpoints).toEqual({
      chat: "/api/chat-bot",
      session: "/api/session",
      lead: "/api/lead",
      feedback: "/api/feedback",
      analytics: "/api/events",
      linkClick: "/api/link-click",
    });
    expect(DEFAULT_CONFIG.features).toMatchObject({
      attachments: false,
      emojiPicker: true,
      voiceInput: true,
      feedback: true,
      leadCapture: true,
      persistence: true,
      sessions: true,
      linkClickTracking: true,
      maxLength: 10000,
    });
    expect(DEFAULT_CONFIG.dimensions).toEqual({
      width: "700px",
      height: "790px",
      compactWidth: "400px",
      compactHeight: "790px",
    });
    expect(DEFAULT_CONFIG.position).toBe("bottom-right");
    expect(DEFAULT_CONFIG.launcher.enabled).toBe(true);
    expect(DEFAULT_CONFIG.launcher.imageUrl.startsWith("data:image/png;base64,")).toBe(true);
    expect(DEFAULT_CONFIG.launcher.hoverImageUrl.startsWith("data:image/gif;base64,")).toBe(true);
    expect(DEFAULT_CONFIG.storage.namespace).toBe("default");
    expect(DEFAULT_CONFIG.approvedLinkDomains).toEqual(["managementconcepts.com"]);
    expect(DEFAULT_CONFIG.analytics.enabled).toBe(true);
  });

  it("supports shorthand aliases and nested config", () => {
    const config = resolveConfig(
      {
        id: "custom",
        title: "Helper",
        apiUrl: "https://api.example.com/chat",
        logoUrl: "https://cdn.example.com/logo.png",
        welcomeMessage: "Hello!",
        placeholder: "Ask me",
        position: "top-left",
        initialOpen: true,
        dimensions: { width: 480, height: "60vh", compactWidth: "320", compactHeight: 600 },
        features: { attachments: true },
        fileAttachments: { accept: "image/*", maxSizeBytes: 1024 },
        analytics: { enabled: false, endpoint: "https://api.example.com/events" },
        storage: { namespace: "tenant-a" },
        approvedLinkDomains: ["example.org"],
        leadEncryptionPublicKey: "pub",
        customCss: ".x{}",
        zIndex: 50,
        maxHistoryMessages: 10,
        maxContentLength: 1000,
        errors: { connectionMessage: "Offline" },
      },
      DEFAULT_CONFIG
    );

    expect(config.id).toBe("custom");
    expect(config.title).toBe("Helper");
    expect(config.branding.brandName).toBe("Helper");
    expect(config.endpoints.chat).toBe("https://api.example.com/chat");
    expect(config.endpoints.analytics).toBe("https://api.example.com/events");
    expect(config.analytics.endpoint).toBe("https://api.example.com/events");
    expect(config.analytics.enabled).toBe(false);
    expect(config.branding.logoUrl).toBe("https://cdn.example.com/logo.png");
    expect(config.welcomeMessage).toBe("Hello!");
    expect((config.welcome as unknown as Record<string, unknown>).message).toBeUndefined();
    expect(config.placeholder).toBe("Ask me");
    expect(config.position).toBe("top-left");
    expect(config.initialOpen).toBe(true);
    expect(config.dimensions).toEqual({
      width: "480px",
      height: "60vh",
      compactWidth: "320px",
      compactHeight: "600px",
    });
    expect(config.features.attachments).toBe(true);
    expect(config.features.maxLength).toBe(10000);
    expect(config.fileAttachments).toMatchObject({ accept: "image/*", maxSizeBytes: 1024 });
    expect(config.storage.namespace).toBe("tenant-a");
    expect(config.approvedLinkDomains).toEqual(["example.org"]);
    expect(config.leadEncryptionPublicKey).toBe("pub");
    expect(config.customCss).toBe(".x{}");
    expect(config.zIndex).toBe(50);
    expect(config.maxHistoryMessages).toBe(10);
    expect(config.maxContentLength).toBe(1000);
    expect(config.errors.connectionMessage).toBe("Offline");
    expect(config.errors.sessionEndedMessage).toBe(DEFAULT_CONFIG.errors.sessionEndedMessage);
  });

  it("maps welcome.message and fileAttachments.enabled to their canonical fields", () => {
    const config = resolveConfig({
      welcome: { message: "Welcome via nested", starters: ["One"] },
      fileAttachments: { enabled: true },
      features: { attachments: undefined },
    });
    expect(config.welcomeMessage).toBe("Welcome via nested");
    expect(config.welcome.starters).toEqual(["One"]);
    expect(config.features.attachments).toBe(true);
  });

  it("resolves theme shorthand, colors and custom CSS variables", () => {
    const dark = resolveConfig({ theme: "dark" });
    expect(dark.theme.mode).toBe("dark");
    expect(dark.theme.colors).toEqual({});

    const themed = resolveConfig({
      theme: {
        mode: "auto",
        colors: { primary: "#0055ff", textPrimary: "#111111" },
        cssVariables: { "--mento-radius": "12px", "widget-width": "500px" },
        fontFamily: "Inter, sans-serif",
      },
    });
    expect(themed.theme.mode).toBe("auto");
    expect(themed.theme.colors).toEqual({ primary: "#0055ff", textPrimary: "#111111" });
    expect(themed.theme.cssVariables).toEqual({
      "--mento-radius": "12px",
      "widget-width": "500px",
    });
    expect(themed.theme.fontFamily).toBe("Inter, sans-serif");
  });

  it("accepts boolean and partial object helpTip config", () => {
    expect(resolveConfig({ launcher: { helpTip: false } }).launcher.helpTip).toMatchObject({
      enabled: false,
      title: DEFAULT_CONFIG.launcher.helpTip.title,
    });
    expect(
      resolveConfig({ launcher: { helpTip: { enabled: true, title: "Hi", durationMs: 1000 } } })
        .launcher.helpTip
    ).toMatchObject({
      enabled: true,
      title: "Hi",
      durationMs: 1000,
      text: DEFAULT_CONFIG.launcher.helpTip.text,
    });
  });

  it("disables REST sessions when a custom chat handler is first configured", () => {
    const handler = vi.fn(async () => "ok");
    const auto = resolveConfig({ onMessage: handler });
    expect(auto.features.sessions).toBe(false);

    const explicit = resolveConfig({ onMessage: handler, features: { sessions: true } });
    expect(explicit.features.sessions).toBe(true);

    const adapterAuto = resolveConfig({ adapter: { streamChat: handler } });
    expect(adapterAuto.features.sessions).toBe(false);

    // Updating an unrelated field must not re-enable/disrupt the decision.
    const updated = updateResolvedConfig(auto, { title: "Still custom" });
    expect(updated.features.sessions).toBe(false);
    expect(updated.title).toBe("Still custom");
    expect(updated.id).toBe(auto.id);
  });

  it("merges updates onto the current resolved config and preserves id", () => {
    const current = resolveConfig({
      id: "widget-a",
      theme: { mode: "light", colors: { primary: "#111" } },
      title: "A",
    });
    const next = updateResolvedConfig(current, {
      theme: { colors: { primaryHover: "#222" } },
      features: { feedback: false },
      dimensions: { width: 500 },
    });
    expect(next.id).toBe("widget-a");
    expect(next.title).toBe("A");
    expect(next.theme.colors).toEqual({ primary: "#111", primaryHover: "#222" });
    expect(next.features.feedback).toBe(false);
    expect(next.dimensions.width).toBe("500px");
    expect(next.dimensions.height).toBe(current.dimensions.height);
  });

  it("deep-merges plain objects while replacing arrays and functions", () => {
    const mergeFn = vi.fn();
    const merged = deepMerge(
      { a: { b: 1, c: [1, 2] }, fn: () => 1, list: ["a"] },
      { a: { c: [3] }, fn: mergeFn, list: ["b"] }
    );
    expect(merged.a).toEqual({ b: 1, c: [3] });
    expect(merged.fn).toBe(mergeFn);
    expect(merged.list).toEqual(["b"]);
  });

  it("builds prefixed DOM event names", () => {
    expect(widgetDomEventName("open")).toBe("chatbot:open");
    expect(widgetDomEventName("message-received")).toBe("chatbot:message-received");
  });
});
