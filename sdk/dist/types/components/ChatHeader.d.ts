import React from "react";
interface Props {
    onMinimize: () => void;
    onClose?: () => void;
    isMaximized?: boolean;
    onSoundToggle?: () => void;
    soundMuted?: boolean;
    onDownload?: () => void;
    onNewChat?: () => void;
    disabled?: boolean;
}
export default function ChatHeader({ onMinimize, onClose, isMaximized, onSoundToggle, soundMuted, onDownload, onNewChat, disabled, }: Props): React.JSX.Element;
export {};
