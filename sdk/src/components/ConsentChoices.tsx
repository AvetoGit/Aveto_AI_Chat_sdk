import React from "react";
import type { ConsentPrompt } from "../services/parseSuggestions";

interface Props {
  consent: ConsentPrompt;
  onSelect: (text: string, accepted: boolean) => void;
  disabled?: boolean;
  answered?: boolean;
  selectedAnswer?: string;
}

export default function ConsentChoices({
  consent,
  onSelect,
  disabled,
  answered,
  selectedAnswer,
}: Props) {
  const locked = Boolean(disabled || answered);
  const selected = (option: string) =>
    Boolean(answered && selectedAnswer && selectedAnswer.trim().toLowerCase() === option.trim().toLowerCase());

  return (
    <div
      className={`mento-clarify mento-consent${answered ? " mento-clarify--answered" : ""}`}
      aria-label="Form consent"
    >
      {consent.question ? <div className="mento-clarify-question">{consent.question}</div> : null}
      <div className="mento-consent-options">
        <button
          type="button"
          className={`mento-clarify-option mento-consent-option mento-consent-option--yes${
            selected(consent.yes) ? " mento-clarify-option--selected" : ""
          }`}
          onClick={() => onSelect(consent.yes, true)}
          disabled={locked}
        >
          {consent.yes}
        </button>
        <button
          type="button"
          className={`mento-clarify-option mento-consent-option${
            selected(consent.no) ? " mento-clarify-option--selected" : ""
          }`}
          onClick={() => onSelect(consent.no, false)}
          disabled={locked}
        >
          {consent.no}
        </button>
      </div>
    </div>
  );
}
