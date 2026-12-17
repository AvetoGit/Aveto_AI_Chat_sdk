import React, { FormEvent, useEffect, useRef, useState } from "react";
import type { ClarifyPrompt } from "../services/parseSuggestions";

/** Sent when the visitor skips a clarifying question — keep in sync with the system prompt. */
export const CLARIFY_SKIP_MESSAGE = "Skip for now";

interface Props {
  clarify: ClarifyPrompt;
  onSelect: (text: string) => void;
  disabled?: boolean;
  answered?: boolean;
  selectedAnswer?: string;
  binary?: boolean;
}

export default function ClarifyChoices({
  clarify,
  onSelect,
  disabled,
  answered,
  selectedAnswer,
  binary,
}: Props) {
  const [customOpen, setCustomOpen] = useState(false);
  const [customValue, setCustomValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const locked = Boolean(disabled || answered);

  // "Something else…" swaps a chip near the bottom of a tall card for an input;
  // reveal the card's footer so the new input and "Skip for now" stay visible.
  useEffect(() => {
    if (!customOpen || locked) return;
    inputRef.current?.focus();
    footerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [customOpen, locked]);

  const submitCustom = (event?: FormEvent) => {
    event?.preventDefault();
    const text = customValue.trim();
    if (!text || locked) return;
    onSelect(text);
    setCustomValue("");
    setCustomOpen(false);
  };

  const isSelected = (option: string) =>
    Boolean(answered && selectedAnswer && selectedAnswer.trim().toLowerCase() === option.trim().toLowerCase());

  const otherSelected =
    Boolean(answered && selectedAnswer) &&
    !clarify.options.some((option) => isSelected(option)) &&
    selectedAnswer !== CLARIFY_SKIP_MESSAGE;

  return (
    <div
      className={`mento-clarify${answered ? " mento-clarify--answered" : ""}`}
      aria-label="Clarifying question"
    >
      <div className="mento-clarify-question">{clarify.question}</div>

      <div className="mento-clarify-options">
        {clarify.options.map((option) => (
          <button
            key={option}
            type="button"
            className={`mento-clarify-option${isSelected(option) ? " mento-clarify-option--selected" : ""}`}
            onClick={() => onSelect(option)}
            disabled={locked}
          >
            {option}
          </button>
        ))}

        {binary ? null : answered ? (
          otherSelected ? (
            <div className="mento-clarify-option mento-clarify-option--selected mento-clarify-option--other">
              {selectedAnswer}
            </div>
          ) : null
        ) : customOpen ? (
          <form className="mento-clarify-option mento-clarify-option--editing" onSubmit={submitCustom}>
            <input
              ref={inputRef}
              type="text"
              value={customValue}
              onChange={(e) => setCustomValue(e.target.value)}
              placeholder="Type your answer…"
              disabled={locked}
              maxLength={500}
              aria-label="Type your own answer"
            />
            <button type="submit" disabled={locked || !customValue.trim()} aria-label="Send answer">
              Send
            </button>
            <button
              type="button"
              className="mento-clarify-cancel"
              onClick={() => {
                setCustomOpen(false);
                setCustomValue("");
              }}
              disabled={locked}
            >
              Cancel
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="mento-clarify-option mento-clarify-option--other"
            onClick={() => setCustomOpen(true)}
            disabled={locked}
          >
            Something else…
          </button>
        )}
      </div>

      {binary ? null : (
      <div className="mento-clarify-footer" ref={footerRef}>
        <button
          type="button"
          className={`mento-clarify-skip${selectedAnswer === CLARIFY_SKIP_MESSAGE ? " mento-clarify-skip--selected" : ""}`}
          onClick={() => onSelect(CLARIFY_SKIP_MESSAGE)}
          disabled={locked}
        >
          Skip for now
        </button>
      </div>
      )}
    </div>
  );
}
