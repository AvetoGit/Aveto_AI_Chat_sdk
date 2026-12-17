import React from "react";
import type { ClarifyPrompt } from "../services/parseSuggestions";
/** Sent when the visitor skips a clarifying question — keep in sync with the system prompt. */
export declare const CLARIFY_SKIP_MESSAGE = "Skip for now";
interface Props {
    clarify: ClarifyPrompt;
    onSelect: (text: string) => void;
    disabled?: boolean;
    answered?: boolean;
    selectedAnswer?: string;
    binary?: boolean;
}
export default function ClarifyChoices({ clarify, onSelect, disabled, answered, selectedAnswer, binary, }: Props): React.JSX.Element;
export {};
