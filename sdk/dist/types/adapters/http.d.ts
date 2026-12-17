import type { AuthConfig } from "../config/types";
/** Resolve the `fetch` credentials mode from auth config. */
export declare function authCredentials(auth: AuthConfig | undefined, fallback?: RequestCredentials): RequestCredentials;
/** True when auth config supplies a token or extra headers (disables sendBeacon). */
export declare function hasAuthConfig(auth: AuthConfig | undefined): boolean;
/**
 * Build request headers from `extra` + auth config. Never logs headers or
 * tokens; a failing header/token provider is non-fatal and falls back.
 */
export declare function buildRequestHeaders(auth: AuthConfig | undefined, extra?: Record<string, string>): Promise<Record<string, string>>;
