import { DEFAULT_CONFIG } from "../config/defaults";
import { updateResolvedConfig } from "../config/resolve";
import type { ChatbotWidgetConfig, EventsConfig, ResolvedChatbotConfig, ThemeColors, WidgetEventName } from "../config/types";
import { widgetDomEventName } from "../config/types";
import type { LinkClickPayload, ResolvedAdapter } from "../adapters/types";
import { resolveAdapter } from "../adapters/resolve";
import { trackEvent as trackAnalytics, trackLinkClick as trackLinkAnalytics, type EventParams } from "../services/analytics";
import { storedConversationId } from "../services/chatSession";
import type { WidgetEventDetailMap } from "../context/WidgetContext";

export interface WidgetSnapshot {
  config: ResolvedChatbotConfig;
  adapter: ResolvedAdapter;
  isOpen: boolean;
}

export interface WidgetControllerOptions {
  config?: ResolvedChatbotConfig;
  instanceId?: string;
  /** Host element that receives DOM CustomEvents and theme attributes/variables. */
  host?: HTMLElement | null;
}

type Listener = () => void;

const COLOR_VARIABLES: Record<keyof ThemeColors, string> = {
  primary: "--mento-primary",
  primaryHover: "--mento-primary-hover",
  background: "--mento-background",
  assistantBubble: "--mento-assistant-bubble",
  userBubble: "--mento-user-bubble",
  textPrimary: "--mento-text-primary",
  textSecondary: "--mento-text-secondary",
  border: "--mento-border",
  success: "--mento-success",
  welcomeBg: "--mento-welcome-bg",
  welcomeText: "--mento-welcome-text",
  inputBg: "--mento-input-bg",
  linkSecondary: "--mento-link-secondary",
};

const EVENT_CALLBACKS: Record<WidgetEventName, keyof EventsConfig> = {
  open: "onOpen",
  close: "onClose",
  "message-sent": "onMessageSent",
  "message-received": "onMessageReceived",
  "conversation-started": "onConversationStarted",
  "conversation-ended": "onConversationEnded",
  error: "onError",
};

function normalizeCssVariableName(name: string): string {
  if (name.startsWith("--")) return name;
  if (name.startsWith("mento-")) return `--${name}`;
  return `--mento-${name}`;
}

function resolveThemeMode(mode: ResolvedChatbotConfig["theme"]["mode"]): "light" | "dark" {
  if (mode === "light" || mode === "dark") return mode;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

/**
 * Framework-agnostic widget controller. Owns resolved config, the adapter,
 * open/closed state, theme application and event dispatch; React components
 * subscribe to it through `useSyncExternalStore`.
 */
export class WidgetController {
  instanceId: string;
  private config: ResolvedChatbotConfig;
  private adapter: ResolvedAdapter;
  private host: HTMLElement | null;
  private isOpenState: boolean;
  private snapshot: WidgetSnapshot;
  private listeners = new Set<Listener>();
  private destroyed = false;
  private appliedStyleKeys = new Set<string>();
  private mediaQuery: MediaQueryList | null = null;
  private mediaQueryListener: (() => void) | null = null;

  constructor(options: WidgetControllerOptions = {}) {
    this.config = options.config ?? DEFAULT_CONFIG;
    this.instanceId = options.instanceId ?? this.config.id;
    this.host = options.host ?? null;
    this.adapter = resolveAdapter(this.config);
    this.isOpenState = Boolean(this.config.initialOpen);
    this.snapshot = { config: this.config, adapter: this.adapter, isOpen: this.isOpenState };
    this.applyHostTheme();
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): WidgetSnapshot => this.snapshot;

  getConfig = (): ResolvedChatbotConfig => this.config;

  getAdapter = (): ResolvedAdapter => this.adapter;

  setInstanceId(instanceId: string): void {
    this.instanceId = instanceId;
  }

  isOpen = (): boolean => this.isOpenState;

  open = (): void => {
    if (this.destroyed || this.isOpenState) return;
    this.isOpenState = true;
    this.updateSnapshot();
    this.track("chat_open");
    this.emit("open", {});
  };

  close = (): void => {
    if (this.destroyed || !this.isOpenState) return;
    this.isOpenState = false;
    this.updateSnapshot();
    this.emit("close", {});
  };

  toggle = (): void => {
    if (this.isOpenState) this.close();
    else this.open();
  };

  /** Merge a partial config patch onto the current config. */
  updateConfig = (patch: ChatbotWidgetConfig): void => {
    if (this.destroyed) return;
    const next = updateResolvedConfig(this.config, { ...patch, id: this.config.id });
    this.setResolvedConfigInternal(next);
  };

  /** Replace the resolved config wholesale (used when attributes/property are recombined). */
  replaceConfig = (config: ResolvedChatbotConfig): void => {
    if (this.destroyed) return;
    this.setResolvedConfigInternal(config);
  };

  private setResolvedConfigInternal(config: ResolvedChatbotConfig): void {
    this.config = config;
    this.adapter = resolveAdapter(config);
    this.updateSnapshot();
    this.applyHostTheme();
  }

  private updateSnapshot(): void {
    this.snapshot = { config: this.config, adapter: this.adapter, isOpen: this.isOpenState };
    for (const listener of Array.from(this.listeners)) {
      try {
        listener();
      } catch (error) {
        console.error("[ChatbotWidget] listener failed:", error);
      }
    }
  }

  emit = <K extends WidgetEventName>(event: K, detail: WidgetEventDetailMap[K]): void => {
    if (this.destroyed) return;
    const fullDetail = { instanceId: this.instanceId, ...detail };
    const callbackName = EVENT_CALLBACKS[event];
    const callback = this.config.events?.[callbackName] as ((value: typeof fullDetail) => void) | undefined;
    if (callback) {
      try {
        callback(fullDetail);
      } catch (error) {
        console.error(`[ChatbotWidget] ${callbackName} callback failed:`, error);
      }
    }
    if (this.host) {
      try {
        this.host.dispatchEvent(
          new CustomEvent(widgetDomEventName(event), {
            detail: fullDetail,
            bubbles: true,
            composed: true,
          })
        );
      } catch (error) {
        console.error("[ChatbotWidget] CustomEvent dispatch failed:", error);
      }
    }
  };

  track = (eventName: string, params?: EventParams): void => {
    if (this.destroyed) return;
    const namespace = this.config.storage.namespace;
    trackAnalytics(
      {
        namespace,
        enabled: this.config.analytics.enabled,
        adapter: this.adapter,
        onEvent: this.config.analytics.onEvent,
        conversationId: () => storedConversationId(namespace),
      },
      eventName,
      params
    );
  };

  trackLinkClick = (
    payload: Omit<LinkClickPayload, "conversation_id"> & { conversation_id?: string }
  ): void => {
    if (this.destroyed || !this.config.features.linkClickTracking) return;
    const namespace = this.config.storage.namespace;
    trackLinkAnalytics(
      {
        namespace,
        adapter: this.adapter,
        conversationId: () => storedConversationId(namespace),
      },
      payload
    );
  };

  /** Apply position/theme attributes and CSS custom properties to the host element. */
  applyHostTheme(): void {
    const host = this.host;
    if (!host) return;
    host.setAttribute("data-position", this.config.position);
    this.syncThemeModeAttribute();
    this.applyStyleVariables(host);
  }

  private syncThemeModeAttribute(): void {
    const host = this.host;
    if (!host) return;
    const mode = this.config.theme.mode;

    if (mode === "auto" && typeof window !== "undefined" && typeof window.matchMedia === "function") {
      if (!this.mediaQuery) {
        this.mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
        this.mediaQueryListener = () => {
          if (this.host && this.config.theme.mode === "auto") {
            this.host.setAttribute("data-theme-mode", resolveThemeMode("auto"));
          }
        };
        if (typeof this.mediaQuery.addEventListener === "function") {
          this.mediaQuery.addEventListener("change", this.mediaQueryListener);
        } else if (typeof this.mediaQuery.addListener === "function") {
          this.mediaQuery.addListener(this.mediaQueryListener);
        }
      }
    } else if (this.mediaQuery && this.mediaQueryListener) {
      if (typeof this.mediaQuery.removeEventListener === "function") {
        this.mediaQuery.removeEventListener("change", this.mediaQueryListener);
      } else if (typeof this.mediaQuery.removeListener === "function") {
        this.mediaQuery.removeListener(this.mediaQueryListener);
      }
      this.mediaQuery = null;
      this.mediaQueryListener = null;
    }

    host.setAttribute("data-theme-mode", resolveThemeMode(mode));
  }

  private applyStyleVariables(host: HTMLElement): void {
    for (const key of this.appliedStyleKeys) {
      host.style.removeProperty(key);
    }
    this.appliedStyleKeys.clear();

    const setVar = (name: string, value: string | number | undefined) => {
      if (value === undefined || value === null) return;
      const key = normalizeCssVariableName(name);
      try {
        host.style.setProperty(key, String(value));
        this.appliedStyleKeys.add(key);
      } catch {
        /* invalid CSS property name/value; ignore */
      }
    };

    const { dimensions, theme } = this.config;
    setVar("widget-width", dimensions.width);
    setVar("widget-height", dimensions.height);
    setVar("compact-width", dimensions.compactWidth);
    setVar("compact-height", dimensions.compactHeight);
    if (this.config.zIndex !== undefined) setVar("z-index", this.config.zIndex);

    for (const [token, value] of Object.entries(theme.colors)) {
      if (value === undefined) continue;
      const variable = COLOR_VARIABLES[token as keyof ThemeColors];
      if (variable) setVar(variable, value);
    }
    for (const [name, value] of Object.entries(theme.cssVariables)) {
      if (value !== undefined) setVar(name, value);
    }
    if (theme.fontFamily) setVar("font-family", theme.fontFamily);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.mediaQuery && this.mediaQueryListener) {
      if (typeof this.mediaQuery.removeEventListener === "function") {
        this.mediaQuery.removeEventListener("change", this.mediaQueryListener);
      } else if (typeof this.mediaQuery.removeListener === "function") {
        this.mediaQuery.removeListener(this.mediaQueryListener);
      }
    }
    this.mediaQuery = null;
    this.mediaQueryListener = null;
    if (this.host) {
      for (const key of this.appliedStyleKeys) {
        this.host.style.removeProperty(key);
      }
      this.host.removeAttribute("data-position");
      this.host.removeAttribute("data-theme-mode");
    }
    this.appliedStyleKeys.clear();
    this.listeners.clear();
  }
}
