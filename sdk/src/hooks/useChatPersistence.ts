import { useState, useEffect, useCallback, useRef } from "react";
import type { ChatMessage } from "../adapters/types";

const MESSAGES_KEY = "chat_messages";
const STORAGE_EVENT_KEY = "chat_storage_update";

export interface PersistenceOptions {
  /** Storage namespace. `"default"` preserves legacy key names. */
  namespace?: string;
  /** When false, messages are kept in memory only. Defaults to true. */
  enabled?: boolean;
}

export function messagesStorageKey(namespace = "default"): string {
  return namespace === "default" ? MESSAGES_KEY : `${MESSAGES_KEY}:${namespace}`;
}

function storageEventKey(namespace: string): string {
  return namespace === "default" ? STORAGE_EVENT_KEY : `${STORAGE_EVENT_KEY}:${namespace}`;
}

function localUpdateEventName(namespace: string): string {
  return namespace === "default" ? "chat:local-update" : `chat:local-update:${namespace}`;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export function loadMessages(namespace = "default"): ChatMessage[] | null {
  if (!isBrowser()) return null;
  try {
    const stored = localStorage.getItem(messagesStorageKey(namespace));
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return null;
    return parsed.map((msg: unknown) => {
      const m = msg as Record<string, unknown>;
      return {
        id: typeof m.id === "string" ? m.id : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        role: m.role === "user" || m.role === "assistant" ? m.role : "assistant",
        content: typeof m.content === "string" ? m.content : "",
        timestamp:
          typeof m.timestamp === "string" || typeof m.timestamp === "number"
            ? new Date(m.timestamp)
            : new Date(),
        courses: Array.isArray(m.courses) ? m.courses : undefined,
        suggestions: Array.isArray(m.suggestions) ? m.suggestions : undefined,
        clarify: m.clarify && typeof m.clarify === "object" ? (m.clarify as ChatMessage["clarify"]) : undefined,
        clarifyAnswered: typeof m.clarifyAnswered === "boolean" ? m.clarifyAnswered : undefined,
        clarifyAnswer: typeof m.clarifyAnswer === "string" ? m.clarifyAnswer : undefined,
        consent: m.consent && typeof m.consent === "object" ? (m.consent as ChatMessage["consent"]) : undefined,
        consentAnswered: typeof m.consentAnswered === "boolean" ? m.consentAnswered : undefined,
        consentAnswer: typeof m.consentAnswer === "string" ? m.consentAnswer : undefined,
        path: m.path && typeof m.path === "object" ? (m.path as ChatMessage["path"]) : undefined,
      } as ChatMessage;
    });
  } catch {
    return null;
  }
}

export function saveMessages(messages: ChatMessage[], namespace = "default"): void {
  if (!isBrowser()) return;
  try {
    const toStore = messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      timestamp: m.timestamp.toISOString(),
      courses: m.courses,
      suggestions: m.suggestions,
      clarify: m.clarify,
      clarifyAnswered: m.clarifyAnswered,
      clarifyAnswer: m.clarifyAnswer,
      consent: m.consent,
      consentAnswered: m.consentAnswered,
      consentAnswer: m.consentAnswer,
      path: m.path,
    }));
    localStorage.setItem(messagesStorageKey(namespace), JSON.stringify(toStore));
    // Always update timestamp to trigger storage event in other tabs.
    localStorage.setItem(storageEventKey(namespace), String(Date.now()));
    // Dispatch local event for same-tab awareness.
    window.dispatchEvent(new Event(localUpdateEventName(namespace)));
  } catch {
    // Ignore storage errors (quota, private mode).
  }
}

export function clearMessages(namespace = "default"): void {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(messagesStorageKey(namespace));
    localStorage.setItem(storageEventKey(namespace), String(Date.now()));
    window.dispatchEvent(new Event(localUpdateEventName(namespace)));
  } catch {
    // Ignore.
  }
}

export function useChatPersistence(
  getInitialMessages: () => ChatMessage[],
  options: PersistenceOptions = {}
) {
  const namespace = options.namespace ?? "default";
  const enabled = options.enabled ?? true;

  const [messages, setMessagesState] = useState<ChatMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const getInitialRef = useRef(getInitialMessages);
  getInitialRef.current = getInitialMessages;
  const isInitializedRef = useRef(false);

  useEffect(() => {
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    if (!enabled || !isBrowser()) {
      setMessagesState(getInitialRef.current());
      setHydrated(true);
      return;
    }

    const storedMessages = loadMessages(namespace);
    if (storedMessages && storedMessages.length > 0) {
      setMessagesState(storedMessages);
    } else {
      const initial = getInitialRef.current();
      setMessagesState(initial);
      saveMessages(initial, namespace);
    }
    setHydrated(true);

    const handleStorageChange = (event: StorageEvent) => {
      if (
        event.key === messagesStorageKey(namespace) ||
        event.key === storageEventKey(namespace) ||
        event.key === null
      ) {
        const loaded = loadMessages(namespace);
        setMessagesState(loaded && loaded.length ? loaded : getInitialRef.current());
      }
    };

    const handleLocalUpdate = () => {
      const loaded = loadMessages(namespace);
      if (loaded) setMessagesState(loaded);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        const loaded = loadMessages(namespace);
        setMessagesState(loaded && loaded.length ? loaded : getInitialRef.current());
      }
    };

    window.addEventListener("storage", handleStorageChange);
    window.addEventListener(localUpdateEventName(namespace), handleLocalUpdate);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener(localUpdateEventName(namespace), handleLocalUpdate);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [namespace, enabled]);

  const persistMessages = useCallback(
    (newMessages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
      setMessagesState((prev) => {
        const resolved = typeof newMessages === "function" ? newMessages(prev) : newMessages;
        if (enabled) saveMessages(resolved, namespace);
        return resolved;
      });
    },
    [enabled, namespace]
  );

  const clearChat = useCallback(() => {
    const fresh = getInitialRef.current();
    setMessagesState(fresh);
    if (enabled) saveMessages(fresh, namespace);
  }, [enabled, namespace]);

  const resetChat = useCallback(() => {
    if (enabled) clearMessages(namespace);
    const fresh = getInitialRef.current();
    setMessagesState(fresh);
    if (enabled) saveMessages(fresh, namespace);
  }, [enabled, namespace]);

  return {
    messages,
    setMessages: persistMessages,
    clearChat,
    resetChat,
    hydrated,
  };
}

export { MESSAGES_KEY, STORAGE_EVENT_KEY };
