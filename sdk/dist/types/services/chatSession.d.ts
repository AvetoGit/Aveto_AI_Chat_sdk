import type { ResolvedAdapter } from "../adapters/types";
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
export declare function chatMetadata(): ChatMetadata | undefined;
export declare function conversationStorageKey(namespace?: string): string;
/**
 * The active conversation id, if this browser has one.
 *
 * The in-chat lead form includes this so the backend can link the lead to the
 * chat session. The backend only accepts the id when the session cookie also
 * proves ownership.
 */
export declare function storedConversationId(namespace?: string): string | null;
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
export declare function useChatSession({ adapter, enabled, namespace, metadata, onStarted, onEnded, onError, }: ChatSessionOptions): ChatSession;
