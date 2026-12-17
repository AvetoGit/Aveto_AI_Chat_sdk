import React from "react";
import { useWidget } from "../context/WidgetContext";
import { LuShieldCheck } from "react-icons/lu";

export default function ChatFooter() {
  const { config } = useWidget();
  return (
    <div className="mento-footer">
      <LuShieldCheck size={16} />
      <span>{config.branding.footer}</span>
    </div>
  );
}
