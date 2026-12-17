/**
 * Approved link policy for assistant-rendered URLs.
 *
 * The chatbot only renders links to configured web properties (the base domain
 * and its subdomains) plus validated `mailto:` addresses. Anything else —
 * protocol-relative URLs, `javascript:`/`data:` schemes, userinfo, non-default
 * ports or lookalike domains — is treated as plain text.
 *
 * This is a display policy. Rendering an approved hyperlink never triggers a
 * server-side request; the browser navigates only when the visitor clicks.
 */

const APPROVED_BASE_DOMAIN = "managementconcepts.com";

function hasUnsafeChars(value: string): boolean {
  return /[\u0000-\u0020\u007f]/.test(value);
}

function normalizeDomains(domains?: readonly string[]): string[] {
  const source = domains && domains.length ? domains : [APPROVED_BASE_DOMAIN];
  return source
    .map((domain) => domain.trim().toLowerCase().replace(/^\.+/, "").replace(/\.+$/, ""))
    .filter(Boolean);
}

export function isApprovedHttpsUrl(raw: string, domains?: readonly string[]): boolean {
  if (typeof raw !== "string") return false;
  const value = raw;
  if (!value || value !== value.trim()) return false;
  if (hasUnsafeChars(value)) return false;
  // Protocol-relative URLs would inherit the page scheme and bypass a scheme check.
  if (value.startsWith("//")) return false;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port) return false;

  const host = url.hostname.toLowerCase();
  if (!host || host.endsWith(".") || host.includes("%")) return false;
  return normalizeDomains(domains).some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export function isSafeMailto(raw: string): boolean {
  if (typeof raw !== "string" || raw !== raw.trim() || hasUnsafeChars(raw)) return false;
  // Plain address only: no query/fragment headers, whitespace or extra hosts.
  return /^mailto:[^@\s?#]+@[^@\s?#]+\.[^@\s?#]+$/i.test(raw);
}

export function isApprovedLinkHref(raw: string, domains?: readonly string[]): boolean {
  if (typeof raw !== "string") return false;
  if (/^mailto:/i.test(raw)) return isSafeMailto(raw);
  return isApprovedHttpsUrl(raw, domains);
}

const COURSE_PATH_MARKERS = ["/course/", "/product/", "/certificate-program/", "/certificate_program"];

export function isCourseUrl(raw: string, domains?: readonly string[]): boolean {
  if (!isApprovedHttpsUrl(raw, domains)) return false;
  const path = new URL(raw).pathname.toLowerCase();
  return COURSE_PATH_MARKERS.some((marker) => path.includes(marker));
}

export function courseLabelFor(raw: string): "Program" | "Course" | "Link" {
  try {
    const path = new URL(raw).pathname.toLowerCase();
    if (path.includes("/certificate-program") || path.includes("/certificate_program")) return "Program";
    if (path.includes("/product/") || path.includes("/course/")) return "Course";
  } catch {
    // fall through
  }
  return "Link";
}

export { APPROVED_BASE_DOMAIN };
