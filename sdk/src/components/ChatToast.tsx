import React from "react";
import { LuX } from "react-icons/lu";

interface Props {
  message: string;
  onClose: () => void;
}

export default function ChatToast({ message, onClose }: Props) {
  return (
    <div className="mento-toast">
      <span>{message}</span>
      <button type="button" onClick={onClose} aria-label="Close">
        <LuX size={14} />
      </button>
    </div>
  );
}
