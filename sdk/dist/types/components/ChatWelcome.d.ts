import React from "react";
interface Props {
    suggestions: string[];
    onSuggestionClick?: (text: string) => void;
    disabled?: boolean;
}
export default function ChatWelcome({ suggestions, onSuggestionClick, disabled }: Props): React.JSX.Element | null;
export {};
