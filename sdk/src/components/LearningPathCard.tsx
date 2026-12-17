import React from "react";
import type { LearningPath } from "../services/parseSuggestions";
import { isApprovedHttpsUrl } from "../services/approvedLinks";
import { useWidget } from "../context/WidgetContext";

interface Props {
  path: LearningPath;
}

function StepLink({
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
      <a href={url} target="_blank" rel="noopener noreferrer" className="mento-path-step-title">
        {name}
      </a>
    );
  }
  return <div className="mento-path-step-title">{name}</div>;
}

export default function LearningPathCard({ path }: Props) {
  const { config } = useWidget();
  const domains = config.approvedLinkDomains;
  return (
    <div className="mento-path" role="group" aria-label={`Learning path: ${path.title}`}>
      <div className="mento-path-header">
        <div className="mento-path-kicker">Learning path</div>
        <div className="mento-path-title">{path.title}</div>
        {path.summary ? <div className="mento-path-summary">{path.summary}</div> : null}
      </div>

      <ol className="mento-path-steps">
        {path.steps.map((step, index) => (
          <li key={`${step.name}-${index}`} className="mento-path-step">
            <div className="mento-path-rail" aria-hidden="true">
              <div className="mento-path-step-index">{index + 1}</div>
              {index < path.steps.length - 1 ? <div className="mento-path-connector" /> : null}
            </div>
            <div className="mento-path-step-body">
              <StepLink name={step.name} url={step.url} domains={domains} />
              {step.blurb ? <div className="mento-path-step-blurb">{step.blurb}</div> : null}
            </div>
          </li>
        ))}
      </ol>

      {path.alts && path.alts.length > 0 && (
        <div className="mento-path-alts">
          <div className="mento-path-alts-label">Also consider</div>
          {path.alts.map((alt, index) => (
            <div key={`${alt.name}-${index}`} className="mento-path-alt">
              <StepLink name={alt.name} url={alt.url} domains={domains} />
              {alt.blurb ? <div className="mento-path-step-blurb">{alt.blurb}</div> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
