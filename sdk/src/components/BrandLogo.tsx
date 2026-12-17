import React from "react";
import { useWidget } from "../context/WidgetContext";

/** Header logo / message avatar using the configured image or text fallback. */
export default function BrandLogo({ className = "mento-logo" }: { className?: string }) {
  const { config } = useWidget();
  const { logoUrl, logoText } = config.branding;
  return (
    <div className={className}>
      {logoUrl ? <img src={logoUrl} alt="" className="mento-brand-image" /> : logoText}
    </div>
  );
}
