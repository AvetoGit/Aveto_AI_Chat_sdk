import React from "react";
import { isCourseUrl } from "../services/approvedLinks";
interface Props {
    href: string;
    children: React.ReactNode;
    domains?: readonly string[];
}
/** Styled chip for approved course/program links inside markdown. */
export default function CourseLinkChip({ href, children, domains }: Props): React.JSX.Element;
export { isCourseUrl };
