import type { ResolvedChatbotConfig } from "../config/types";
import type { CourseItem, LearningPath, PathStep } from "../services/parseSuggestions";
import type { ChatAdapter } from "./types";
export interface RestAdapterOptions {
    config: ResolvedChatbotConfig;
}
/**
 * Built-in REST adapter reproducing the original Mento backend contract:
 * SSE chat stream, session lifecycle, lead capture, feedback and analytics.
 */
export declare function createRestAdapter({ config }: RestAdapterOptions): Required<ChatAdapter>;
export type { CourseItem, LearningPath, PathStep };
