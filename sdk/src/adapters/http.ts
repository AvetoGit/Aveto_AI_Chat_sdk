import type { AuthConfig } from "../config/types";

/** Resolve the `fetch` credentials mode from auth config. */
export function authCredentials(
  auth: AuthConfig | undefined,
  fallback: RequestCredentials = "same-origin"
): RequestCredentials {
  return auth?.credentials ?? fallback;
}

/** True when auth config supplies a token or extra headers (disables sendBeacon). */
export function hasAuthConfig(auth: AuthConfig | undefined): boolean {
  return Boolean(auth?.token || auth?.getToken || auth?.headers);
}

/**
 * Build request headers from `extra` + auth config. Never logs headers or
 * tokens; a failing header/token provider is non-fatal and falls back.
 */
export async function buildRequestHeaders(
  auth: AuthConfig | undefined,
  extra?: Record<string, string>
): Promise<Record<string, string>> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  if (!auth) return headers;

  if (typeof auth.headers === "function") {
    try {
      Object.assign(headers, await auth.headers());
    } catch {
      /* header provider failure is non-fatal; request proceeds without extra headers */
    }
  } else if (auth.headers) {
    Object.assign(headers, auth.headers);
  }

  let token = auth.token;
  if (auth.getToken) {
    try {
      const resolved = await auth.getToken();
      if (resolved !== undefined && resolved !== null) token = resolved ?? token;
    } catch {
      /* fall back to static token if available */
    }
  }
  if (token) {
    const header = auth.header || "Authorization";
    const scheme = auth.scheme === undefined ? "Bearer" : auth.scheme;
    headers[header] = scheme ? `${scheme} ${token}` : token;
  }
  return headers;
}
