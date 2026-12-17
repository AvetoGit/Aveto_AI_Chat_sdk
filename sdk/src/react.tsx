"use client";

import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import type {
  ChatbotWidgetConfig,
  EventsConfig,
  ResolvedChatbotConfig,
  WidgetCloseEventDetail,
  WidgetConversationEndedDetail,
  WidgetConversationStartedDetail,
  WidgetErrorDetail,
  WidgetMessageReceivedDetail,
  WidgetMessageSentDetail,
  WidgetOpenEventDetail,
} from "./config/types";
import {
  ChatbotWidgetElement,
  CHATBOT_ELEMENT_TAG,
  defineChatbotElement,
} from "./widget";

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

type EventCallbackSnapshot = {
  configEvents: EventsConfig | undefined;
  props: EventsConfig;
};

/**
 * React integration for the chat widget.
 *
 * This is a thin wrapper over the same `<ai-chatbot-widget>` custom element
 * (Shadow DOM, Web Component API, script SDK lifecycle), so React apps use the
 * exact same implementation and styling isolation as every other integration.
 */
const ChatbotWidgetReact = forwardRef<ChatbotWidgetReactHandle, ChatbotWidgetReactProps>(
  function ChatbotWidgetReact(
    {
      config,
      id,
      className,
      style,
      onOpen,
      onClose,
      onMessageSent,
      onMessageReceived,
      onConversationStarted,
      onConversationEnded,
      onError,
    },
    ref
  ) {
    const elementRef = useRef<ChatbotWidgetElement | null>(null);

    const callbacksRef = useRef<EventCallbackSnapshot>({
      configEvents: config?.events,
      props: {},
    });
    callbacksRef.current = {
      configEvents: config?.events,
      props: {
        onOpen,
        onClose,
        onMessageSent,
        onMessageReceived,
        onConversationStarted,
        onConversationEnded,
        onError,
      },
    };

    useEffect(() => {
      defineChatbotElement();
    }, []);

    const stableEvents = useMemo<EventsConfig>(
      () => ({
        onOpen: (detail: WidgetOpenEventDetail) => {
          (callbacksRef.current.props.onOpen ?? callbacksRef.current.configEvents?.onOpen)?.(detail);
        },
        onClose: (detail: WidgetCloseEventDetail) => {
          (callbacksRef.current.props.onClose ?? callbacksRef.current.configEvents?.onClose)?.(detail);
        },
        onMessageSent: (detail: WidgetMessageSentDetail) => {
          (callbacksRef.current.props.onMessageSent ?? callbacksRef.current.configEvents?.onMessageSent)?.(detail);
        },
        onMessageReceived: (detail: WidgetMessageReceivedDetail) => {
          (callbacksRef.current.props.onMessageReceived ?? callbacksRef.current.configEvents?.onMessageReceived)?.(detail);
        },
        onConversationStarted: (detail: WidgetConversationStartedDetail) => {
          (callbacksRef.current.props.onConversationStarted ?? callbacksRef.current.configEvents?.onConversationStarted)?.(detail);
        },
        onConversationEnded: (detail: WidgetConversationEndedDetail) => {
          (callbacksRef.current.props.onConversationEnded ?? callbacksRef.current.configEvents?.onConversationEnded)?.(detail);
        },
        onError: (detail: WidgetErrorDetail) => {
          (callbacksRef.current.props.onError ?? callbacksRef.current.configEvents?.onError)?.(detail);
        },
      }),
      []
    );

    const mergedConfig = useMemo<ChatbotWidgetConfig>(
      () => ({ ...(config ?? {}), events: stableEvents }),
      [config, stableEvents]
    );

    useEffect(() => {
      defineChatbotElement();
      const element = elementRef.current;
      if (!element) return;
      element.config = mergedConfig;
    }, [mergedConfig]);

    useImperativeHandle(
      ref,
      () => ({
        open: () => elementRef.current?.open(),
        close: () => elementRef.current?.close(),
        toggle: () => elementRef.current?.toggle(),
        updateConfig: (patch) => elementRef.current?.updateConfig(patch),
        destroy: () => elementRef.current?.destroy(),
        getConfig: () => elementRef.current?.getConfig() ?? null,
        isOpen: () => elementRef.current?.isOpen() ?? false,
        getElement: () => elementRef.current,
      }),
      []
    );

    return React.createElement(CHATBOT_ELEMENT_TAG, {
      ref: elementRef as unknown as React.Ref<HTMLElement>,
      id,
      className,
      style,
      suppressHydrationWarning: true,
    });
  }
);

if (typeof window !== "undefined" && typeof customElements !== "undefined") {
  defineChatbotElement();
}

export { ChatbotWidgetReact };
export default ChatbotWidgetReact;

export type {
  ChatbotWidgetConfig,
  ResolvedChatbotConfig,
  EventsConfig,
  BrandingConfig,
  ThemeConfig,
  ThemeColors,
  LauncherConfig,
  WelcomeConfig,
  FileAttachmentConfig,
  FeatureToggles,
  AuthConfig,
  AnalyticsConfig,
  EndpointsConfig,
  WidgetOpenEventDetail,
  WidgetCloseEventDetail,
  WidgetMessageSentDetail,
  WidgetMessageReceivedDetail,
  WidgetConversationStartedDetail,
  WidgetConversationEndedDetail,
  WidgetErrorDetail,
} from "./config/types";
