"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ResolvedAdapter } from "../adapters/types";

/**
 * Server-side conversation session for the chat widget.
 *
 * The backend only persists a transcript when the request carries a
 * ``conversation_id`` plus the session cookie issued by the session endpoint.
 * We keep the opaque id in sessionStorage (never the token); the adapter is
 * responsible for creating/restoring/ending sessions. If the session cannot be
 * created the chat still works; replies are simply not stored.
 */

const LEGACY_CONVERSATION_KEY = "mc_conversation_id";

export interface ChatMetadata {
  page_url?: string;
  referrer?: string;
  site?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  ga_client_id?: string;
}

/** First-touch attribution captured in the browser; omitted on the server. */
export function chatMetadata(): ChatMetadata | undefined {
  if (typeof window === "undefined") return undefined;
  const params = new URLSearchParams(window.location.search);
  const pick = (key: string) => params.get(key) || undefined;
  return {
    page_url: window.location.href,
    referrer: document.referrer || undefined,
    site: window.location.hostname,
    utm_source: pick("utm_source"),
    utm_medium: pick("utm_medium"),
    utm_campaign: pick("utm_campaign"),
    utm_term: pick("utm_term"),
    utm_content: pick("utm_content"),
    ga_client_id: pick("ga_client_id"),
  };
}

export function conversationStorageKey(namespace = "default"): string {
  return namespace === "default" ? LEGACY_CONVERSATION_KEY : `${LEGACY_CONVERSATION_KEY}:${namespace}`;
}

function readStoredId(namespace: string): string | null {
  try {
    return sessionStorage.getItem(conversationStorageKey(namespace));
  } catch {
    return null;
  }
}

/**
 * The active conversation id, if this browser has one.
 *
 * The in-chat lead form includes this so the backend can link the lead to the
 * chat session. The backend only accepts the id when the session cookie also
 * proves ownership.
 */
export function storedConversationId(namespace = "default"): string | null {
  return readStoredId(namespace);
}

function storeId(id: string | null, namespace: string): void {
  try {
    const key = conversationStorageKey(namespace);
    if (id) sessionStorage.setItem(key, id);
    else sessionStorage.removeItem(key);
  } catch {
    /* storage disabled; the chat still answers */
  }
}

export interface ChatSessionOptions {
  adapter: ResolvedAdapter;
  enabled?: boolean;
  namespace?: string;
  metadata?: () => unknown;
  onStarted?: (conversationId: string) => void;
  onEnded?: (conversationId: string) => void;
  onError?: (error: unknown) => void;
}

export interface ChatSession {
  conversationId: string | null;
  ready: boolean;
  /** Return the current session id, restoring or creating one on demand. */
  ensure: () => Promise<string | null>;
  /** End the current conversation and start a new one. */
  rotate: () => Promise<string | null>;
  /** Adopt a conversation id returned by a custom chat API. */
  setConversationId: (id: string | null) => void;
}

export function useChatSession({
  adapter,
  enabled = true,
  namespace = "default",
  metadata,
  onStarted,
  onEnded,
  onError,
}: ChatSessionOptions): ChatSession {
  const [conversationId, setConversationIdState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const idRef = useRef<string | null>(null);
  const pendingRef = useRef<Promise<string | null> | null>(null);
  const mountedRef = useRef(true);
  // Bumped on every rotate so an in-flight restore cannot adopt a stale id.
  const generationRef = useRef(0);
  const callbacksRef = useRef({ metadata, onStarted, onEnded, onError, adapter, enabled, namespace });
  callbacksRef.current = { metadata, onStarted, onEnded, onError, adapter, enabled, namespace };

  const adopt = useCallback((id: string | null) => {
    idRef.current = id;
    if (mountedRef.current) setConversationIdState(id);
  }, []);

  const ensure = useCallback(async (): Promise<string | null> => {
    const { adapter: currentAdapter, enabled: isEnabled, namespace: ns, metadata: metadataFn } =
      callbacksRef.current;
    if (idRef.current) return idRef.current;
    if (!isEnabled || !currentAdapter.createSession) return null;
    if (!pendingRef.current) {
      const generation = generationRef.current;
      const task: Promise<string | null> = (async () => {
        try {
          const stored = readStoredId(ns);
          if (stored && currentAdapter.restoreSession) {
            try {
              if (await currentAdapter.restoreSession(stored)) return stored;
            } catch {
              /* fall through to a fresh session */
            }
            storeId(null, ns);
          }
          const id = await currentAdapter.createSession?.(metadataFn?.());
          if (!id) return null;
          if (generationRef.current === generation) {
            storeId(id, ns);
            adopt(id);
            callbacksRef.current.onStarted?.(id);
            return id;
          }
          return null;
        } catch (error) {
          callbacksRef.current.onError?.(error);
          return null;
        }
      })();
      pendingRef.current = task;
      void task.finally(() => {
        // Only clear our own slot; rotate may already have replaced it.
        if (pendingRef.current === task) pendingRef.current = null;
      });
    }
    return pendingRef.current;
  }, [adopt]);

  const setConversationId = useCallback(
    (id: string | null) => {
      generationRef.current += 1;
      pendingRef.current = null;
      storeId(id, callbacksRef.current.namespace);
      adopt(id);
    },
    [adopt]
  );

  const rotate = useCallback(async (): Promise<string | null> => {
    const { adapter: currentAdapter, namespace: ns } = callbacksRef.current;
    const previous = idRef.current;
    generationRef.current += 1;
    pendingRef.current = null;
    storeId(null, ns);
    adopt(null);
    if (previous) {
      callbacksRef.current.onEnded?.(previous);
      void currentAdapter.endSession?.(previous).catch((error: unknown) => {
        /* best effort; an idle session is reaped by the backend */
        callbacksRef.current.onError?.(error);
      });
    }
    return ensure();
  }, [adopt, ensure]);

  useEffect(() => {
    mountedRef.current = true;
    if (!enabled || !adapter.createSession) {
      setReady(true);
      return () => {
        mountedRef.current = false;
      };
    }
    void ensure().finally(() => {
      if (mountedRef.current) setReady(true);
    });
    return () => {
      mountedRef.current = false;
    };
  }, [adapter, enabled, ensure, namespace]);

  return { conversationId, ready, ensure, rotate, setConversationId };
}
