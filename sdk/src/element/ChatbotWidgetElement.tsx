import { createRoot, type Root } from "react-dom/client";
import { DEFAULT_CONFIG } from "../config/defaults";
import { deepMerge, resolveConfig } from "../config/resolve";
import type { ChatbotWidgetConfig, ResolvedChatbotConfig, ThemeConfig, ThemeMode, WidgetPosition } from "../config/types";
import { WIDGET_CSS } from "../styles/generated";
import { WidgetController } from "../controller/WidgetController";
import WidgetShell from "../WidgetShell";

export const CHATBOT_ELEMENT_TAG = "ai-chatbot-widget";

// Allows the SDK to be imported during server-side rendering (e.g. Next.js),
// where HTMLElement is undefined. The real base is used in browsers.
const HTMLElementBase: typeof HTMLElement =
  typeof HTMLElement !== "undefined" ? HTMLElement : (class {} as unknown as typeof HTMLElement);

let instanceCounter = 0;

const ATTRIBUTE_NAMES = [
  "instance-id",
  "title",
  "subtitle",
  "welcome-message",
  "placeholder",
  "api-url",
  "bot-id",
  "logo-url",
  "position",
  "theme",
  "theme-mode",
  "initial-open",
  "width",
  "height",
  "compact-width",
  "compact-height",
  "z-index",
  "font-family",
  "brand-name",
  "organization",
  "tagline",
  "welcome-title",
  "description",
  "footer",
  "logo-text",
  "user-label",
  "assistant-label",
  "privacy-policy-url",
  "launcher-enabled",
  "launcher-aria-label",
  "launcher-tooltip",
  "launcher-image-url",
  "launcher-hover-image-url",
  "help-tip-enabled",
  "help-tip-title",
  "help-tip-text",
  "help-tip-duration-ms",
  "help-tip-once",
  "features-attachments",
  "features-emoji-picker",
  "features-voice-input",
  "features-sound",
  "features-feedback",
  "features-lead-capture",
  "features-download-transcript",
  "features-new-chat",
  "features-minimize",
  "features-persistence",
  "features-sessions",
  "features-link-click-tracking",
  "max-length",
  "max-history-messages",
  "max-content-length",
  "endpoint-chat",
  "endpoint-session",
  "endpoint-lead",
  "endpoint-feedback",
  "endpoint-analytics",
  "endpoint-link-click",
  "file-attachments-accept",
  "file-attachments-max-size",
  "analytics-enabled",
  "storage-namespace",
  "lead-encryption-public-key",
  "approved-link-domains",
  "custom-css",
] as const;

const POSITIONS = new Set<WidgetPosition>(["bottom-right", "bottom-left", "top-right", "top-left"]);
const THEME_MODES = new Set<ThemeMode>(["light", "dark", "auto"]);

function parseBooleanAttribute(value: string | null): boolean | undefined {
  if (value === null) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === "" || normalized === "true" || normalized === "1" || normalized === "yes" || normalized === "on") {
    return true;
  }
  if (normalized === "false" || normalized === "0" || normalized === "no" || normalized === "off") {
    return false;
  }
  return true;
}

function parseNumberAttribute(value: string | null): number | undefined {
  if (value === null) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export interface ChatbotWidgetElementApi {
  readonly instanceId?: string;
  config: ChatbotWidgetConfig | ResolvedChatbotConfig;
  open(): void;
  close(): void;
  toggle(): void;
  updateConfig(patch: ChatbotWidgetConfig): void;
  destroy(): void;
  getConfig(): ResolvedChatbotConfig | null;
  isOpen(): boolean;
}

/**
 * `<ai-chatbot-widget>` custom element.
 *
 * Renders the widget inside an isolated Shadow DOM, accepts simple config via
 * attributes and complex config via the `config` JS property, and dispatches
 * `chatbot:*` CustomEvents on the host element.
 */
export class ChatbotWidgetElement extends HTMLElementBase {
  static get observedAttributes(): readonly string[] {
    return ATTRIBUTE_NAMES;
  }

  private initialized = false;
  private instanceId = "";
  private propertyConfig: ChatbotWidgetConfig = {};
  private attributeConfig: ChatbotWidgetConfig = {};
  private shadow: ShadowRoot | null = null;
  private styleEl: HTMLStyleElement | null = null;
  private mountEl: HTMLDivElement | null = null;
  private root: Root | null = null;
  private controller: WidgetController | null = null;
  private unsubscribe: (() => void) | null = null;
  private lastCss = "";

  get config(): ChatbotWidgetConfig | ResolvedChatbotConfig {
    return this.controller?.getConfig() ?? this.propertyConfig;
  }

  set config(value: ChatbotWidgetConfig) {
    this.propertyConfig = value && typeof value === "object" ? value : {};
    if (this.initialized) this.rebuildConfig();
  }

  get instanceIdValue(): string {
    return this.instanceId;
  }

  connectedCallback(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.attributeConfig = this.readAttributeConfig();

    const raw = deepMerge({ ...this.attributeConfig }, this.propertyConfig) as ChatbotWidgetConfig;
    this.instanceId =
      (typeof raw.id === "string" && raw.id) ||
      this.getAttribute("id") ||
      `chatbot-${++instanceCounter}`;
    const resolved = resolveConfig(raw, DEFAULT_CONFIG, this.instanceId);

    this.shadow = this.shadowRoot ?? this.attachShadow({ mode: "open" });
    this.styleEl = document.createElement("style");
    this.styleEl.setAttribute("data-chatbot-widget-styles", "");
    this.mountEl = document.createElement("div");
    this.mountEl.setAttribute("data-chatbot-widget-root", "");
    this.shadow.appendChild(this.styleEl);
    this.shadow.appendChild(this.mountEl);

    this.controller = new WidgetController({
      config: resolved,
      instanceId: this.instanceId,
      host: this,
    });
    this.unsubscribe = this.controller.subscribe(() => this.syncStyles());
    this.syncStyles();

    this.root = createRoot(this.mountEl);
    this.root.render(<WidgetShell controller={this.controller} />);
  }

  disconnectedCallback(): void {
    this.cleanup();
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) return;
    if (!this.initialized) return;
    this.attributeConfig = this.readAttributeConfig();
    this.rebuildConfig();
    void name;
  }

  open(): void {
    this.controller?.open();
  }

  close(): void {
    this.controller?.close();
  }

  toggle(): void {
    this.controller?.toggle();
  }

  updateConfig(patch: ChatbotWidgetConfig): void {
    this.propertyConfig = deepMerge(this.propertyConfig, patch) as ChatbotWidgetConfig;
    if (this.initialized) this.rebuildConfig();
  }

  destroy(): void {
    if (this.isConnected) {
      this.remove();
    } else {
      this.cleanup();
    }
  }

  getConfig(): ResolvedChatbotConfig | null {
    return this.controller?.getConfig() ?? null;
  }

  isOpen(): boolean {
    return this.controller?.isOpen() ?? false;
  }

  private rebuildConfig(): void {
    if (!this.controller) return;
    const raw = deepMerge({ ...this.attributeConfig }, this.propertyConfig) as ChatbotWidgetConfig;
    const nextInstanceId =
      (typeof raw.id === "string" && raw.id) || this.getAttribute("id") || this.instanceId;
    if (nextInstanceId !== this.instanceId) {
      this.instanceId = nextInstanceId;
      this.controller.setInstanceId(nextInstanceId);
    }
    const resolved = resolveConfig(raw, DEFAULT_CONFIG, this.instanceId);
    this.controller.replaceConfig(resolved);
  }

  private syncStyles(): void {
    if (!this.styleEl) return;
    const customCss = this.controller?.getConfig().customCss;
    const css = customCss ? `${WIDGET_CSS}\n${customCss}` : WIDGET_CSS;
    if (css !== this.lastCss) {
      this.styleEl.textContent = css;
      this.lastCss = css;
    }
  }

  private cleanup(): void {
    if (!this.initialized) return;
    this.initialized = false;
    this.unsubscribe?.();
    this.unsubscribe = null;
    const root = this.root;
    this.root = null;
    if (root) {
      // Defer so removing the element during a parent React commit does not
      // synchronously unmount a nested root mid-render.
      queueMicrotask(() => {
        try {
          root.unmount();
        } catch (error) {
          console.error("[ChatbotWidget] unmount failed:", error);
        }
      });
    }
    this.controller?.destroy();
    this.controller = null;
    this.styleEl?.remove();
    this.mountEl?.remove();
    this.styleEl = null;
    this.mountEl = null;
    this.shadow = null;
    this.lastCss = "";
  }

  private readAttributeConfig(): ChatbotWidgetConfig {
    const config: Record<string, unknown> = {};
    const setValue = (target: Record<string, unknown>, key: string, value: unknown) => {
      if (value !== undefined) target[key] = value;
    };
    const str = (name: string): string | undefined => {
      const value = this.getAttribute(name);
      return value === null ? undefined : value;
    };
    const num = (name: string): number | undefined => parseNumberAttribute(this.getAttribute(name));
    const bool = (name: string): boolean | undefined => parseBooleanAttribute(this.getAttribute(name));

    setValue(config, "id", str("instance-id"));
    setValue(config, "title", str("title"));
    setValue(config, "subtitle", str("subtitle"));
    setValue(config, "welcomeMessage", str("welcome-message"));
    setValue(config, "placeholder", str("placeholder"));
    setValue(config, "apiUrl", str("api-url"));
    setValue(config, "botId", str("bot-id"));
    setValue(config, "logoUrl", str("logo-url"));
    setValue(config, "leadEncryptionPublicKey", str("lead-encryption-public-key"));
    setValue(config, "customCss", str("custom-css"));

    const position = str("position");
    if (position && POSITIONS.has(position as WidgetPosition)) {
      config.position = position;
    }
    const themeMode = str("theme-mode") ?? str("theme");
    if (themeMode && THEME_MODES.has(themeMode as ThemeMode)) {
      config.theme = { mode: themeMode };
    }
    const fontFamily = str("font-family");
    if (fontFamily) {
      config.theme = { ...((config.theme as ThemeConfig | undefined) ?? {}), fontFamily };
    }
    setValue(config, "initialOpen", bool("initial-open"));
    setValue(config, "zIndex", num("z-index"));

    const maxHistoryMessages = num("max-history-messages");
    setValue(config, "maxHistoryMessages", maxHistoryMessages);
    const maxContentLength = num("max-content-length");
    setValue(config, "maxContentLength", maxContentLength);

    const dimensions: Record<string, unknown> = {};
    setValue(dimensions, "width", str("width"));
    setValue(dimensions, "height", str("height"));
    setValue(dimensions, "compactWidth", str("compact-width"));
    setValue(dimensions, "compactHeight", str("compact-height"));
    if (Object.keys(dimensions).length) config.dimensions = dimensions;

    const branding: Record<string, unknown> = {};
    setValue(branding, "brandName", str("brand-name"));
    setValue(branding, "organization", str("organization"));
    setValue(branding, "tagline", str("tagline"));
    setValue(branding, "welcomeTitle", str("welcome-title"));
    setValue(branding, "description", str("description"));
    setValue(branding, "footer", str("footer"));
    setValue(branding, "logoText", str("logo-text"));
    setValue(branding, "userLabel", str("user-label"));
    setValue(branding, "assistantLabel", str("assistant-label"));
    setValue(branding, "privacyPolicyUrl", str("privacy-policy-url"));
    if (Object.keys(branding).length) config.branding = branding;

    const launcher: Record<string, unknown> = {};
    setValue(launcher, "enabled", bool("launcher-enabled"));
    setValue(launcher, "ariaLabel", str("launcher-aria-label"));
    setValue(launcher, "tooltip", str("launcher-tooltip"));
    setValue(launcher, "imageUrl", str("launcher-image-url"));
    setValue(launcher, "hoverImageUrl", str("launcher-hover-image-url"));
    const helpTip: Record<string, unknown> = {};
    setValue(helpTip, "enabled", bool("help-tip-enabled"));
    setValue(helpTip, "title", str("help-tip-title"));
    setValue(helpTip, "text", str("help-tip-text"));
    setValue(helpTip, "durationMs", num("help-tip-duration-ms"));
    setValue(helpTip, "oncePerBrowser", bool("help-tip-once"));
    if (Object.keys(helpTip).length) launcher.helpTip = helpTip;
    if (Object.keys(launcher).length) config.launcher = launcher;

    const features: Record<string, unknown> = {};
    setValue(features, "attachments", bool("features-attachments"));
    setValue(features, "emojiPicker", bool("features-emoji-picker"));
    setValue(features, "voiceInput", bool("features-voice-input"));
    setValue(features, "sound", bool("features-sound"));
    setValue(features, "feedback", bool("features-feedback"));
    setValue(features, "leadCapture", bool("features-lead-capture"));
    setValue(features, "downloadTranscript", bool("features-download-transcript"));
    setValue(features, "newChat", bool("features-new-chat"));
    setValue(features, "minimize", bool("features-minimize"));
    setValue(features, "persistence", bool("features-persistence"));
    setValue(features, "sessions", bool("features-sessions"));
    setValue(features, "linkClickTracking", bool("features-link-click-tracking"));
    setValue(features, "maxLength", num("max-length"));
    if (Object.keys(features).length) config.features = features;

    const endpoints: Record<string, unknown> = {};
    setValue(endpoints, "chat", str("endpoint-chat"));
    setValue(endpoints, "session", str("endpoint-session"));
    setValue(endpoints, "lead", str("endpoint-lead"));
    setValue(endpoints, "feedback", str("endpoint-feedback"));
    setValue(endpoints, "analytics", str("endpoint-analytics"));
    setValue(endpoints, "linkClick", str("endpoint-link-click"));
    if (Object.keys(endpoints).length) config.endpoints = endpoints;

    const fileAttachments: Record<string, unknown> = {};
    setValue(fileAttachments, "accept", str("file-attachments-accept"));
    setValue(fileAttachments, "maxSizeBytes", num("file-attachments-max-size"));
    if (Object.keys(fileAttachments).length) config.fileAttachments = fileAttachments;

    const analyticsEnabled = bool("analytics-enabled");
    if (analyticsEnabled !== undefined) config.analytics = { enabled: analyticsEnabled };

    const namespace = str("storage-namespace");
    if (namespace) config.storage = { namespace };

    const approvedDomains = str("approved-link-domains");
    if (approvedDomains) {
      const domains = approvedDomains
        .split(",")
        .map((domain) => domain.trim())
        .filter(Boolean);
      if (domains.length) config.approvedLinkDomains = domains;
    }

    return config as ChatbotWidgetConfig;
  }
}
