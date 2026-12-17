import React, { useState, useEffect } from "react";
import { useWidget } from "../context/WidgetContext";
import TopicCard from "./TopicCard";
import { LuChevronDown, LuChevronUp } from "react-icons/lu";

interface Props {
  onTopicClick: (msg: string) => void;
  collapseSignal?: number;
}

export default function PopularTopics({ onTopicClick, collapseSignal }: Props) {
  const { config } = useWidget();
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (collapseSignal) setOpen(false);
  }, [collapseSignal]);

  if (!config.topics.length) return null;

  return (
    <div className="mento-topics">
      <div className="mento-topics-header" onClick={() => setOpen((v) => !v)}>
        <span className="mento-topics-heading">{config.welcome.exploreHeading}</span>
        {open ? <LuChevronDown size={18} /> : <LuChevronUp size={18} />}
      </div>
      <div className={`mento-topics-grid-wrap ${open ? "mento-topics-grid-wrap--open" : ""}`}>
        <div className="mento-topics-grid">
          {config.topics.map((t) => (
            <TopicCard key={t.id} title={t.title} icon={t.icon} onClick={() => onTopicClick(t.message)} />
          ))}
        </div>
      </div>
    </div>
  );
}
