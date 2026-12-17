import React from "react";
import type { ConsentPrompt } from "../services/parseSuggestions";
interface Props {
    consent: ConsentPrompt;
    onSelect: (text: string, accepted: boolean) => void;
    disabled?: boolean;
    answered?: boolean;
    selectedAnswer?: string;
}
export default function ConsentChoices({ consent, onSelect, disabled, answered, selectedAnswer, }: Props): React.JSX.Element;
export {};
