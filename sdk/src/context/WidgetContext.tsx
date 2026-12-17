import React, { createContext, useContext } from "react";
import type { ResolvedChatbotConfig, WidgetEventName } from "../config/types";
import type {
  WidgetCloseEventDetail,
  WidgetConversationEndedDetail,
  WidgetConversationStartedDetail,
  WidgetErrorDetail,
  WidgetMessageReceivedDetail,
  WidgetMessageSentDetail,
  WidgetOpenEventDetail,
} from "../config/types";
import type { LinkClickPayload, ResolvedAdapter } from "../adapters/types";
import type { EventParams } from "../services/analytics";

type WithoutInstance<T> = T extends { instanceId: string } ? Omit<T, "instanceId"> : never;

export interface WidgetEventDetailMap {
  open: WithoutInstance<WidgetOpenEventDetail>;
  close: WithoutInstance<WidgetCloseEventDetail>;
  "message-sent": WithoutInstance<WidgetMessageSentDetail>;
  "message-received": WithoutInstance<WidgetMessageReceivedDetail>;
  "conversation-started": WithoutInstance<WidgetConversationStartedDetail>;
  "conversation-ended": WithoutInstance<WidgetConversationEndedDetail>;
  error: WithoutInstance<WidgetErrorDetail>;
}

export interface WidgetContextValue {
  config: ResolvedChatbotConfig;
  adapter: ResolvedAdapter;
  instanceId: string;
  /** Storage namespace for messages, sessions and visitor ids. */
  namespace: string;
  /** Emit a widget event to DOM CustomEvents and configured callbacks. */
  emit: <K extends WidgetEventName>(event: K, detail: WidgetEventDetailMap[K]) => void;
  /** Track a widget analytics event. */
  track: (eventName: string, params?: EventParams) => void;
  /** Track an outbound link click from an assistant answer. */
  trackLinkClick: (payload: Omit<LinkClickPayload, "conversation_id"> & { conversation_id?: string }) => void;
}

export const WidgetContext = createContext<WidgetContextValue | null>(null);

export function useWidget(): WidgetContextValue {
  const value = useContext(WidgetContext);
  if (!value) {
    throw new Error("Chatbot widget components must be rendered inside <ChatbotApp /> or the widget context provider.");
  }
  return value;
}

interface WidgetProviderProps {
  value: WidgetContextValue;
  children: React.ReactNode;
}

export function WidgetProvider({ value, children }: WidgetProviderProps) {
  return <WidgetContext.Provider value={value}>{children}</WidgetContext.Provider>;
}
