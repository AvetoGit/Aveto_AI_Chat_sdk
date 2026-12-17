import React from "react";
import { ChatMessage as Msg } from "../services/chatbot.service";
interface Props {
    messages: Msg[];
    conversationId?: string | null;
    showLeadForm?: boolean;
    onLeadSubmit?: () => void;
    onLeadDismiss?: () => void;
    onSuggestionClick?: (text: string) => void;
    onClarifySelect?: (messageId: string, text: string) => void;
    onConsentSelect?: (messageId: string, text: string, accepted: boolean) => void;
    onFeedback?: (message: Msg, helpful: boolean, comment?: string) => Promise<boolean>;
    suggestionsDisabled?: boolean;
    activeMessageId?: string | null;
}
export default function ChatWindow({ messages, conversationId, showLeadForm, onLeadSubmit, onLeadDismiss, onSuggestionClick, onClarifySelect, onConsentSelect, onFeedback, suggestionsDisabled, activeMessageId, }: Props): React.JSX.Element;
export {};
