import type { ResolvedChatbotConfig } from "../config/types";
import type { ResolvedAdapter } from "./types";
/**
 * Resolve the effective adapter for a config: built-in REST defaults merged with
 * any custom adapter methods. Chat precedence: `apiHandler` > `apiConfig` >
 * `onMessage` > `adapter.streamChat` > built-in REST.
 */
export declare function resolveAdapter(config: ResolvedChatbotConfig): ResolvedAdapter;
