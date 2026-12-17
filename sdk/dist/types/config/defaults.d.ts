import type { ResolvedChatbotConfig, TopicConfig } from "./types";
export declare const CHAT_ERROR_MESSAGE = "Sorry, I'm having trouble connecting right now. Please try again in a moment.";
export declare const SESSION_ENDED_MESSAGE = "That conversation has ended, so I've started a new chat. Please send your message again.";
export declare const INTERRUPTED_SUFFIX = "\n\n_(The response was interrupted. Please try again.)_";
export declare const DEFAULT_TOPICS: TopicConfig[];
export declare const DEFAULT_CONFIG: ResolvedChatbotConfig;
