import React from "react";
import type { ChatbotWidgetConfig, EventsConfig, ResolvedChatbotConfig } from "./config/types";
import { ChatbotWidgetElement } from "./widget";
export interface ChatbotWidgetReactProps extends EventsConfig {
    /** Full widget configuration (same shape as `ChatbotWidget.init({ config })`). */
    config?: ChatbotWidgetConfig;
    id?: string;
    className?: string;
    style?: React.CSSProperties;
}
export interface ChatbotWidgetReactHandle {
    open(): void;
    close(): void;
    toggle(): void;
    updateConfig(patch: ChatbotWidgetConfig): void;
    destroy(): void;
    getConfig(): ResolvedChatbotConfig | null;
    isOpen(): boolean;
    getElement(): ChatbotWidgetElement | null;
}
/**
 * React integration for the chat widget.
 *
 * This is a thin wrapper over the same `<ai-chatbot-widget>` custom element
 * (Shadow DOM, Web Component API, script SDK lifecycle), so React apps use the
 * exact same implementation and styling isolation as every other integration.
 */
declare const ChatbotWidgetReact: React.ForwardRefExoticComponent<ChatbotWidgetReactProps & React.RefAttributes<ChatbotWidgetReactHandle>>;
export { ChatbotWidgetReact };
export default ChatbotWidgetReact;
export type { ChatbotWidgetConfig, ResolvedChatbotConfig, EventsConfig, BrandingConfig, ThemeConfig, ThemeColors, LauncherConfig, WelcomeConfig, FileAttachmentConfig, FeatureToggles, AuthConfig, AnalyticsConfig, EndpointsConfig, WidgetOpenEventDetail, WidgetCloseEventDetail, WidgetMessageSentDetail, WidgetMessageReceivedDetail, WidgetConversationStartedDetail, WidgetConversationEndedDetail, WidgetErrorDetail, } from "./config/types";
