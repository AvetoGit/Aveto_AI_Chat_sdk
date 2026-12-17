import React from "react";
import type { CourseItem } from "../services/parseSuggestions";
interface Props {
    courses: CourseItem[];
    title?: string;
}
/** Renders a recommended course shortlist as cards — not a learning path. */
export default function CourseRecommendationCard({ courses, title, }: Props): React.JSX.Element | null;
export {};
