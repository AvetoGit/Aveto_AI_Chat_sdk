import React from "react";
interface Props {
    message: string;
    onClose: () => void;
}
export default function ChatToast({ message, onClose }: Props): React.JSX.Element;
export {};
