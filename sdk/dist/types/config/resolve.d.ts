import type { ChatbotWidgetConfig, ResolvedChatbotConfig } from "./types";
type Plain = Record<string, unknown>;
export declare function isPlainObject(value: unknown): value is Plain;
/** Deep merge plain objects; arrays and functions are replaced by the patch value. */
export declare function deepMerge<T>(base: T, patch: unknown): T;
/**
 * Merge a partial config with defaults (or an existing resolved config) and
 * normalize shorthand fields into the fully populated resolved shape.
 */
export declare function resolveConfig(input?: ChatbotWidgetConfig, base?: ResolvedChatbotConfig, instanceId?: string): ResolvedChatbotConfig;
/** Merge an update onto an already-resolved config. */
export declare function updateResolvedConfig(current: ResolvedChatbotConfig, patch: ChatbotWidgetConfig): ResolvedChatbotConfig;
export {};
