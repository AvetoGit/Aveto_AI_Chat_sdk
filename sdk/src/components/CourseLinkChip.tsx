import React from "react";
import { courseLabelFor, isApprovedLinkHref, isCourseUrl } from "../services/approvedLinks";

interface Props {
  href: string;
  children: React.ReactNode;
  domains?: readonly string[];
}

function nodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (React.isValidElement(node)) return nodeText((node.props as { children?: React.ReactNode }).children);
  return "";
}

/** Styled chip for approved course/program links inside markdown. */
export default function CourseLinkChip({ href, children, domains }: Props) {
  if (!isApprovedLinkHref(href, domains)) {
    return <>{children}</>;
  }
  const fullLabel = nodeText(children);

  if (!isCourseUrl(href, domains)) {
    return (
      <span className="mento-tip mento-tip--link">
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
        <span className="mento-tip-bubble badge-link-tooltip">{fullLabel}</span>
      </span>
    );
  }

  return (
    <span className="mento-tip mento-tip--link">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mento-course-chip"
      >
        <span className="mento-course-chip-badge" aria-hidden="true">
          {courseLabelFor(href)}
        </span>
        <span className="mento-course-chip-title">{children}</span>
        <span className="mento-course-chip-arrow" aria-hidden="true">
          ↗
        </span>
      </a>
      <span className="mento-tip-bubble badge-link-tooltip">{fullLabel}</span>
    </span>
  );
}

export { isCourseUrl };
