import React from "react";
import type { ChatMessage as Msg } from "../adapters/types";
interface Props {
    message: Msg;
    messageIndex?: number;
    onSuggestionClick?: (text: string) => void;
    onClarifySelect?: (messageId: string, text: string) => void;
    onConsentSelect?: (messageId: string, text: string, accepted: boolean) => void;
    onFeedback?: (message: Msg, helpful: boolean, comment?: string) => Promise<boolean>;
    feedbackEnabled?: boolean;
    feedbackDisabled?: boolean;
    suggestionsDisabled?: boolean;
    activeMessageId?: string | null;
}
export default function ChatMessage({ message, messageIndex, onSuggestionClick, onClarifySelect, onConsentSelect, onFeedback, feedbackEnabled, feedbackDisabled, suggestionsDisabled, activeMessageId, }: Props): React.JSX.Element;
export {};
