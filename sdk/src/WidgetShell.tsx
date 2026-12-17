"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { LuX } from "react-icons/lu";
import type { WidgetContextValue } from "./context/WidgetContext";
import { WidgetProvider } from "./context/WidgetContext";
import type { WidgetController } from "./controller/WidgetController";
import Chatbot from "./components/Chatbot";

function helpTipStorageKey(namespace: string): string {
  return namespace === "default" ? "mento_help_tip_shown" : `mento_help_tip_shown:${namespace}`;
}

export default function WidgetShell({ controller }: { controller: WidgetController }) {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const { config, isOpen } = snapshot;
  const [isHovering, setIsHovering] = useState(false);
  const [showHelpTip, setShowHelpTip] = useState(false);

  const launcher = config.launcher;
  const helpTip = launcher.helpTip;
  const namespace = config.storage.namespace;

  useEffect(() => {
    if (!launcher.enabled || !helpTip.enabled) {
      setShowHelpTip(false);
      return;
    }
    const key = helpTipStorageKey(namespace);
    if (helpTip.oncePerBrowser) {
      try {
        if (localStorage.getItem(key)) return;
      } catch {
        /* storage disabled; show the tip anyway */
      }
    }
    setShowHelpTip(true);
    if (helpTip.oncePerBrowser) {
      try {
        localStorage.setItem(key, "1");
      } catch {
        /* ignore */
      }
    }
    const timer = setTimeout(() => setShowHelpTip(false), Math.max(0, helpTip.durationMs));
    return () => clearTimeout(timer);
  }, [
    launcher.enabled,
    helpTip.enabled,
    helpTip.durationMs,
    helpTip.oncePerBrowser,
    namespace,
  ]);

  useEffect(() => {
    if (isOpen) {
      setShowHelpTip(false);
      setIsHovering(false);
    }
  }, [isOpen]);

  const contextValue = useMemo<WidgetContextValue>(
    () => ({
      config: snapshot.config,
      adapter: snapshot.adapter,
      instanceId: controller.instanceId,
      namespace: snapshot.config.storage.namespace,
      emit: (event, detail) => controller.emit(event, detail),
      track: (eventName, params) => controller.track(eventName, params),
      trackLinkClick: (payload) => controller.trackLinkClick(payload),
    }),
    [snapshot, controller]
  );

  const launcherNode =
    !isOpen && launcher.enabled ? (
      <>
        <button
          type="button"
          className="mento-launcher"
          onClick={() => controller.open()}
          aria-label={launcher.ariaLabel}
          onMouseEnter={() => setIsHovering(true)}
          onMouseLeave={() => setIsHovering(false)}
        >
          <img
            src={isHovering ? launcher.hoverImageUrl : launcher.imageUrl}
            alt=""
            aria-hidden="true"
          />
        </button>
        {showHelpTip ? (
          <div className="mento-help-tip" role="status">
            <button
              type="button"
              className="mento-help-tip-close"
              aria-label="Dismiss help message"
              onClick={() => setShowHelpTip(false)}
            >
              <LuX size={14} />
            </button>
            <div className="mento-help-tip-title">{helpTip.title}</div>
            <p className="mento-help-tip-text">{helpTip.text}</p>
          </div>
        ) : isHovering && launcher.tooltip ? (
          <span className="mento-launcher-tooltip">{launcher.tooltip}</span>
        ) : null}
      </>
    ) : null;

  return (
    <WidgetProvider value={contextValue}>
      {launcherNode}
      {isOpen && <Chatbot onClose={() => controller.close()} onMinimize={() => controller.close()} />}
    </WidgetProvider>
  );
}
