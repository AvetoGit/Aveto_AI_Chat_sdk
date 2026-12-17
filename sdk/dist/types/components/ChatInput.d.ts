import React from "react";
interface Props {
    onSend: (text: string) => void | Promise<void>;
    onTyping?: () => void;
    disabled?: boolean;
}
export default function ChatInput({ onSend, onTyping, disabled }: Props): React.JSX.Element;
export {};
