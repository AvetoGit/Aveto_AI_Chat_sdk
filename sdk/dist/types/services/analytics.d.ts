import type { ChatbotWidgetConfig, WidgetEventName } from "../config/types";
import type { ChatAdapter, LinkClickPayload } from "../adapters/types";
export type EventParams = Record<string, string | number | boolean>;
export interface TrackerOptions {
    instanceId?: string;
    namespace?: string;
    enabled?: boolean;
    adapter?: Pick<ChatAdapter, "trackEvent" | "trackLinkClick">;
    onEvent?: (eventName: string, params?: EventParams) => void;
    conversationId?: () => string | null;
}
export declare function cleanParams(params?: EventParams): Record<string, string | number | boolean> | undefined;
/** Record one interaction. Safe to call on the server (no-op there). */
export declare function trackEvent(tracker: TrackerOptions, eventName: string, params?: EventParams): void;
export interface LinkClickTrackerOptions extends TrackerOptions {
    conversationId: () => string | null;
}
/** Report a click on an assistant-rendered link. */
export declare function trackLinkClick(tracker: LinkClickTrackerOptions, payload: Omit<LinkClickPayload, "conversation_id"> & {
    conversation_id?: string;
}): void;
export type { WidgetEventName };
export type { ChatbotWidgetConfig };
