import React from "react";
import { LuSparkles } from "react-icons/lu";
interface Props {
  suggestions: string[];
  onSelect: (text: string) => void;
  disabled?: boolean;
}

export default function SuggestionChips({ suggestions, onSelect, disabled }: Props) {
  if (!suggestions.length) return null;

  return (
    <div className="mento-suggestions" role="group" aria-label="Suggested follow-up questions">
      <div className="mento-suggestions-label">
        <LuSparkles size={16} color="var(--mento-primary)" /> <span>Explore further</span>
      </div>
      <div className="mento-suggestions-list">
        {suggestions.map((q) => (
          <button
            key={q}
            type="button"
            className="mento-suggestion-chip"
            onClick={() => onSelect(q)}
            disabled={disabled}
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
