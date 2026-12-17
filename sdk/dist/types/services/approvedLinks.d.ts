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
declare const APPROVED_BASE_DOMAIN = "managementconcepts.com";
export declare function isApprovedHttpsUrl(raw: string, domains?: readonly string[]): boolean;
export declare function isSafeMailto(raw: string): boolean;
export declare function isApprovedLinkHref(raw: string, domains?: readonly string[]): boolean;
export declare function isCourseUrl(raw: string, domains?: readonly string[]): boolean;
export declare function courseLabelFor(raw: string): "Program" | "Course" | "Link";
export { APPROVED_BASE_DOMAIN };
