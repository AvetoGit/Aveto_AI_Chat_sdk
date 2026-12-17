import { defineChatbotElement, init, destroy, destroyAll, open, close, toggle, updateConfig, getInstance, listInstances, CHATBOT_ELEMENT_TAG, ChatbotWidgetElement, type InitWidgetOptions, type ChatbotWidgetInstance } from "./widget";
import { WidgetController } from "./controller/WidgetController";
import { DEFAULT_CONFIG } from "./config/defaults";
import { resolveConfig, updateResolvedConfig, deepMerge } from "./config/resolve";
import { widgetDomEventName, WIDGET_DOM_EVENT_PREFIX } from "./config/types";
import { WidgetContext, WidgetProvider, useWidget } from "./context/WidgetContext";
import { encryptLeadPayload } from "./services/leadEncryption";
import { isApprovedHttpsUrl, isApprovedLinkHref, isSafeMailto, isCourseUrl, courseLabelFor, APPROVED_BASE_DOMAIN } from "./services/approvedLinks";
import { parseDefaultSseEvent, normalizeStreamEvent } from "./adapters/protocol";
import { createRestAdapter } from "./adapters/rest";
import { DEFAULT_API_TIMEOUT_MS, normalizeApiResponse, resolveApiTemplate } from "./adapters/flexible";
import { resolveAdapter } from "./adapters/resolve";
import { buildHistory, createMessage, storedMessageSequence } from "./services/chatbot.service";
import { storedConversationId } from "./services/chatSession";
export { CHAT_ERROR_MESSAGE } from "./config/defaults";
export { splitReply } from "./services/parseSuggestions";
export type * from "./config/types";
export type * from "./adapters/types";
export type { EventParams } from "./services/analytics";
export type { WidgetContextValue, WidgetEventDetailMap } from "./context/WidgetContext";
export type { WidgetSnapshot, WidgetControllerOptions } from "./controller/WidgetController";
export type { ChatMetadata, ChatSession, ChatSessionOptions } from "./services/chatSession";
export { defineChatbotElement, init, destroy, destroyAll, open, close, toggle, updateConfig, getInstance, listInstances, CHATBOT_ELEMENT_TAG, ChatbotWidgetElement, WidgetController, DEFAULT_CONFIG, resolveConfig, updateResolvedConfig, deepMerge, WidgetContext, WidgetProvider, useWidget, widgetDomEventName, WIDGET_DOM_EVENT_PREFIX, encryptLeadPayload, isApprovedHttpsUrl, isApprovedLinkHref, isSafeMailto, isCourseUrl, courseLabelFor, APPROVED_BASE_DOMAIN, parseDefaultSseEvent, normalizeStreamEvent, createRestAdapter, DEFAULT_API_TIMEOUT_MS, normalizeApiResponse, resolveApiTemplate, resolveAdapter, buildHistory, createMessage, storedMessageSequence, storedConversationId, };
export type { InitWidgetOptions, ChatbotWidgetInstance };
/**
 * Global `ChatbotWidget` API. When loaded via a script tag the IIFE bundle
 * exposes these functions on `window.ChatbotWidget`.
 */
declare const ChatbotWidget: {
    version: string;
    init: typeof init;
    destroy: typeof destroy;
    destroyAll: typeof destroyAll;
    open: typeof open;
    close: typeof close;
    toggle: typeof toggle;
    updateConfig: typeof updateConfig;
    getInstance: typeof getInstance;
    listInstances: typeof listInstances;
    defineChatbotElement: typeof defineChatbotElement;
    elementTag: string;
};
export default ChatbotWidget;
