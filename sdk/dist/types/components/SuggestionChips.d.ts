import React from "react";
interface Props {
    suggestions: string[];
    onSelect: (text: string) => void;
    disabled?: boolean;
}
export default function SuggestionChips({ suggestions, onSelect, disabled }: Props): React.JSX.Element | null;
export {};
