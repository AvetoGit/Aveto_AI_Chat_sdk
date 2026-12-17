import type { ChatMessage } from "../adapters/types";
declare const MESSAGES_KEY = "chat_messages";
declare const STORAGE_EVENT_KEY = "chat_storage_update";
export interface PersistenceOptions {
    /** Storage namespace. `"default"` preserves legacy key names. */
    namespace?: string;
    /** When false, messages are kept in memory only. Defaults to true. */
    enabled?: boolean;
}
export declare function messagesStorageKey(namespace?: string): string;
export declare function loadMessages(namespace?: string): ChatMessage[] | null;
export declare function saveMessages(messages: ChatMessage[], namespace?: string): void;
export declare function clearMessages(namespace?: string): void;
export declare function useChatPersistence(getInitialMessages: () => ChatMessage[], options?: PersistenceOptions): {
    messages: ChatMessage[];
    setMessages: (newMessages: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
    clearChat: () => void;
    resetChat: () => void;
    hydrated: boolean;
};
export { MESSAGES_KEY, STORAGE_EVENT_KEY };
