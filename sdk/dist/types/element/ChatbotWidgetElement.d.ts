import type { ChatbotWidgetConfig, ResolvedChatbotConfig } from "../config/types";
export declare const CHATBOT_ELEMENT_TAG = "ai-chatbot-widget";
declare const HTMLElementBase: typeof HTMLElement;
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
export declare class ChatbotWidgetElement extends HTMLElementBase {
    static get observedAttributes(): readonly string[];
    private initialized;
    private instanceId;
    private propertyConfig;
    private attributeConfig;
    private shadow;
    private styleEl;
    private mountEl;
    private root;
    private controller;
    private unsubscribe;
    private lastCss;
    get config(): ChatbotWidgetConfig | ResolvedChatbotConfig;
    set config(value: ChatbotWidgetConfig);
    get instanceIdValue(): string;
    connectedCallback(): void;
    disconnectedCallback(): void;
    attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void;
    open(): void;
    close(): void;
    toggle(): void;
    updateConfig(patch: ChatbotWidgetConfig): void;
    destroy(): void;
    getConfig(): ResolvedChatbotConfig | null;
    isOpen(): boolean;
    private rebuildConfig;
    private syncStyles;
    private cleanup;
    private readAttributeConfig;
}
export {};
