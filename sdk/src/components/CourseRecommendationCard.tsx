import React from "react";
import type { CourseItem } from "../services/parseSuggestions";
import { isApprovedHttpsUrl } from "../services/approvedLinks";
import { useWidget } from "../context/WidgetContext";

interface Props {
  courses: CourseItem[];
  title?: string;
}

function CourseTitle({
  name,
  url,
  domains,
}: {
  name: string;
  url?: string | null;
  domains: readonly string[];
}) {
  if (url && isApprovedHttpsUrl(url, domains)) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="mento-course-name mento-course-name--link">
        {name}
      </a>
    );
  }
  return <div className="mento-course-name">{name}</div>;
}

/** Renders a recommended course shortlist as cards — not a learning path. */
export default function CourseRecommendationCard({
  courses,
  title = "Recommended courses",
}: Props) {
  const { config } = useWidget();
  if (!courses.length) return null;

  return (
    <div className="mento-course-panel" role="group" aria-label={title}>
      <div className="mento-course-panel-header">
        <div className="mento-course-panel-kicker">Courses</div>
        <div className="mento-course-panel-title">{title}</div>
      </div>
      <div className="mento-course-list">
        {courses.map((course, index) => (
          <div key={`${course.name}-${index}`} className="mento-course-card">
            <CourseTitle name={course.name} url={course.url} domains={config.approvedLinkDomains} />
            {course.blurb ? <div className="mento-course-desc">{course.blurb}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
