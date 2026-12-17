import React from "react";
import { useWidget } from "../context/WidgetContext";

interface Props {
  suggestions: string[];
  onSuggestionClick?: (text: string) => void;
  disabled?: boolean;
}

export default function ChatWelcome({ suggestions, onSuggestionClick, disabled }: Props) {
  const { config } = useWidget();
  const { welcome, welcomeMessage } = config;
  if (!suggestions.length) return null;

  return (
    <div className="mento-welcome-screen">
      <div className="mento-bubble mento-bubble--assistant">
        <h2 className="mento-welcome-title">{welcomeMessage}</h2>
        <p className="mento-welcome-intro">{welcome.intro}</p>
      </div>
      <h3 className="mento-welcome-explore">{welcome.exploreHeading}</h3>
      <div className="mento-welcome-cards">
        {suggestions.map((text) => (
          <button
            key={text}
            type="button"
            className="mento-welcome-card"
            onClick={() => onSuggestionClick?.(text)}
            disabled={disabled}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
