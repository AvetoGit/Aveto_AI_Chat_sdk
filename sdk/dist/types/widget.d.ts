import type { ChatbotWidgetConfig, ResolvedChatbotConfig } from "./config/types";
import { ChatbotWidgetElement, CHATBOT_ELEMENT_TAG } from "./element/ChatbotWidgetElement";
export { ChatbotWidgetElement, CHATBOT_ELEMENT_TAG };
/** Register the `<ai-chatbot-widget>` custom element (idempotent, browser-only). */
export declare function defineChatbotElement(tagName?: string): void;
export interface InitWidgetOptions {
    /** Element or CSS selector to append the widget host into. Defaults to `document.body`. */
    container?: Element | string | null;
    config?: ChatbotWidgetConfig;
}
export interface ChatbotWidgetInstance {
    readonly id: string;
    readonly element: ChatbotWidgetElement;
    open(): void;
    close(): void;
    toggle(): void;
    updateConfig(patch: ChatbotWidgetConfig): void;
    destroy(): void;
    getConfig(): ResolvedChatbotConfig;
    isOpen(): boolean;
}
/** Create and mount a widget instance into `options.container`. */
export declare function init(options?: InitWidgetOptions): ChatbotWidgetInstance;
export declare function getInstance(id?: string): ChatbotWidgetInstance | undefined;
export declare function listInstances(): string[];
export declare function open(id?: string): void;
export declare function close(id?: string): void;
export declare function toggle(id?: string): void;
/**
 * Update a widget's config.
 * - `updateConfig(patch)` updates the most recently created instance.
 * - `updateConfig(id, patch)` updates a specific instance by id.
 */
export declare function updateConfig(idOrPatch: string | ChatbotWidgetConfig, patch?: ChatbotWidgetConfig): void;
export declare function destroy(id?: string): void;
export declare function destroyAll(): void;
