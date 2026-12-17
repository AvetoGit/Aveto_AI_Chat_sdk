import React, { useState, useEffect } from "react";
import { useWidget } from "../context/WidgetContext";
import { eventPathMatches } from "../utils/dom";
import { LuX, LuMaximize, LuMinimize, LuEllipsis, LuVolumeX, LuVolume2, LuDownload, LuPen } from "react-icons/lu";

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

export default function ChatHeader({
  onMinimize,
  onClose,
  isMaximized,
  onSoundToggle,
  soundMuted,
  onDownload,
  onNewChat,
  disabled,
}: Props) {
  const { config } = useWidget();
  const [showMenu, setShowMenu] = useState(false);
  const { features, branding, title, subtitle } = config;
  const showSound = features.sound && Boolean(onSoundToggle);
  const showDownload = features.downloadTranscript && Boolean(onDownload);
  const showMore = showSound || showDownload;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (eventPathMatches(e, ".mento-more-wrap")) return;
      setShowMenu(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="mento-header">
      <div className="mento-header-left">
        <div className="mento-logo">
          {branding.logoUrl ? <img src={branding.logoUrl} alt="" className="mento-brand-image" /> : branding.logoText}
        </div>
        <div className="mento-brand">
          <div className="mento-brand-title">{branding.brandName || title}</div>
          <div className="mento-status">
            <span className="mento-status-dot" />
            {subtitle}
          </div>
        </div>
      </div>
      <div className="mento-header-actions">
        {features.minimize && (
          <div className="mento-tip">
            <button
              type="button"
              className="mento-icon-btn icon-not-display"
              onClick={onMinimize}
              aria-label={isMaximized ? "Minimize" : "Maximize"}
            >
              {isMaximized ? <LuMinimize size={16} /> : <LuMaximize size={16} />}
            </button>
            <span className="mento-tip-bubble">{isMaximized ? "Minimize" : "Maximize"}</span>
          </div>
        )}
        {features.newChat && onNewChat && (
          <div className="mento-tip">
            <button
              type="button"
              className="mento-icon-btn"
              onClick={onNewChat}
              aria-label="Start new chat"
              disabled={disabled}
            >
              <LuPen size={16} />
            </button>
            <span className="mento-tip-bubble">New chat</span>
          </div>
        )}
        {showMore && (
          <div className="mento-more-wrap">
            <div className="mento-tip">
              <button
                type="button"
                className="mento-icon-btn mento-more-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMenu((p) => !p);
                }}
                aria-label="More options"
                aria-haspopup="menu"
                aria-expanded={showMenu}
              >
                <LuEllipsis size={16} />
              </button>
              <span className="mento-tip-bubble">More options</span>
            </div>
            {showMenu && (
              <div className="mento-more-dropdown">
                {showSound && (
                  <button
                    type="button"
                    className="mento-more-item"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSoundToggle?.();
                      setShowMenu(false);
                    }}
                  >
                    {soundMuted ? <LuVolumeX size={16} /> : <LuVolume2 size={16} />}
                    <span>{soundMuted ? "Unmute sound" : "Mute sound"}</span>
                  </button>
                )}
                {showDownload && (
                  <button
                    type="button"
                    className="mento-more-item"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDownload?.();
                      setShowMenu(false);
                    }}
                  >
                    <LuDownload size={18} />
                    <span>Download conversation</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {onClose && (
          <div className="mento-tip">
            <button type="button" className="mento-icon-btn" onClick={onClose} aria-label="Close">
              <LuX size={18} />
            </button>
            <span className="mento-tip-bubble">Close</span>
          </div>
        )}
      </div>
    </div>
  );
}
