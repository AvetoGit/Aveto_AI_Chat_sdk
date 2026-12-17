import React from "react";
import BrandLogo from "./BrandLogo";

export default function TypingIndicator({ status }: { status?: string | null }) {
  return (
    <div className="mento-msg-row mento-msg-row--bot mento-msg-row--bot-typing">
      <div className="mento-msg-bot-wrap">
        <BrandLogo className="mento-avatar" />
        <div className="mento-msg-bubble">
          <div className="mento-bubble mento-bubble--assistant mento-typing" role="status" aria-live="polite">
            <span /><span /><span />
            {status && <em className="mento-typing-status">{status}</em>}
          </div>
        </div>
      </div>
    </div>
  );
}
