import React from "react";
import { LuChevronRight } from "react-icons/lu";
import * as Icons from "react-icons/lu";

interface Props {
  title: string;
  icon?: string;
  onClick: () => void;
}

export default function TopicCard({ title, icon, onClick }: Props) {
  const IconComp = ((icon ? (Icons as unknown as Record<string, React.ComponentType<{ size?: number; color?: string }>>)[icon] : undefined) ||
    Icons.LuCircle) as React.ComponentType<{ size?: number; color?: string }>;
  return (
    <button type="button" className="mento-topic-card" onClick={onClick}>
      <IconComp size={22} color="#812339" />
      <span className="mento-topic-title">{title}</span>
      <LuChevronRight size={20} color="#929292" />
    </button>
  );
}
