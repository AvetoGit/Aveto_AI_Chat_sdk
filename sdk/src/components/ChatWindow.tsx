import React, { useCallback, useEffect, useRef, useState } from "react";
import { LuArrowDown } from "react-icons/lu";
import { ChatMessage as Msg, storedMessageSequence } from "../services/chatbot.service";
import { storedConversationId } from "../services/chatSession";
import { useWidget } from "../context/WidgetContext";
import ChatMessage from "./ChatMessage";
import ChatWelcome from "./ChatWelcome";
import LeadCaptureForm from "./LeadCaptureForm";
import BrandLogo from "./BrandLogo";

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

const SCROLL_THRESHOLD = 80;
const SUMMARY_LIMIT = 4000;

/** A plain recap of what the visitor asked, used when the session is not linked. */
function summarizeConversation(messages: Msg[]): string | undefined {
  const userMessages = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content.trim())
    .filter(Boolean);
  if (!userMessages.length) return undefined;
  const body = userMessages.map((m) => `- ${m}`).join("\n");
  const text = `Visitor messages:\n${body}`;
  return text.length > SUMMARY_LIMIT ? text.slice(text.length - SUMMARY_LIMIT) : text;
}

/** Content offset (relative to the scrolled area) of the visitor's latest question. */
function latestQuestionTop(el: HTMLDivElement): number | null {
  const rows = el.querySelectorAll<HTMLElement>(".mento-msg-row--user");
  const row = rows[rows.length - 1];
  if (!row) return null;
  return el.scrollTop + row.getBoundingClientRect().top - el.getBoundingClientRect().top;
}

export default function ChatWindow({
  messages,
  conversationId,
  showLeadForm,
  onLeadSubmit,
  onLeadDismiss,
  onSuggestionClick,
  onClarifySelect,
  onConsentSelect,
  onFeedback,
  suggestionsDisabled,
  activeMessageId,
}: Props) {
  const { config, namespace, trackLinkClick } = useWidget();
  const windowRef = useRef<HTMLDivElement>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const stickToBottom = useRef(true);
  // The assistant reply that was already pinned into view for this turn.
  const anchoredReplyId = useRef<string | null>(null);
  // Our own scrollTo calls also fire onScroll; ignore those so they don't
  // switch off "follow new messages" while the view scrolls itself.
  const autoScrolling = useRef(false);
  const autoScrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollWindow = useCallback((top: number, behavior: ScrollBehavior, guard = true) => {
    const el = windowRef.current;
    if (!el) return;
    if (guard) {
      autoScrolling.current = true;
      if (autoScrollTimer.current) clearTimeout(autoScrollTimer.current);
      autoScrollTimer.current = setTimeout(() => {
        autoScrolling.current = false;
      }, 250);
    }
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
    el.scrollTo({ top: Math.max(0, Math.min(top, maxTop)), behavior });
  }, []);

  const scrollToBottom = (behavior: ScrollBehavior = "smooth") => {
    const el = windowRef.current;
    if (!el) return;
    scrollWindow(el.scrollHeight, behavior);
    stickToBottom.current = true;
    setShowScrollBtn(false);
  };

  const handleScroll = () => {
    const el = windowRef.current;
    if (!el) return;
    if (autoScrolling.current) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= SCROLL_THRESHOLD;
    stickToBottom.current = atBottom;
    setShowScrollBtn(!atBottom);
  };

  const handleLinkClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!config.features.linkClickTracking) return;
    const activeConversationId = conversationId || storedConversationId(namespace);
    if (!activeConversationId) return;
    const target = event.target as Element | null;
    const anchor = target?.closest?.("a") as HTMLAnchorElement | null;
    if (!anchor || anchor.closest(".mento-lead-row")) return;
    const href = anchor.href;
    if (!/^https?:\/\//i.test(href)) return;
    const source = anchor.classList.contains("mento-course-chip")
      ? "course"
      : anchor.classList.contains("mento-path-step-title")
        ? "path"
        : anchor.classList.contains("mento-course-name")
          ? "recommendation"
          : "answer";
    const row = anchor.closest("[data-message-index]");
    const index = row ? Number(row.getAttribute("data-message-index")) : NaN;
    const message = Number.isInteger(index) && index >= 0 ? messages[index] : undefined;
    const messageSequence = message ? storedMessageSequence(messages, message) : undefined;
    trackLinkClick({
      conversation_id: activeConversationId,
      url: href,
      label: (anchor.textContent || "").trim().slice(0, 500) || undefined,
      source,
      ...(messageSequence ? { message_sequence: messageSequence } : {}),
    });
  };

  useEffect(() => {
    const el = windowRef.current;
    if (!el) return;

    // Opening the form is a deliberate hand-off: bring it into view even if the
    // visitor had scrolled up to read an earlier answer.
    if (showLeadForm) {
      stickToBottom.current = true;
      setShowScrollBtn(false);
      scrollWindow(el.scrollHeight, "smooth");
      return;
    }

    const last = messages[messages.length - 1];

    // A new visitor turn always brings the conversation back to the newest end.
    if (last?.role === "user") {
      anchoredReplyId.current = null;
      stickToBottom.current = true;
      setShowScrollBtn(false);
      scrollWindow(el.scrollHeight, "smooth");
      return;
    }

    if (!stickToBottom.current) return;

    const questionTop = latestQuestionTop(el);
    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);

    // While an answer streams in, follow the newest text until the question can
    // be pinned to the top; from then on the reply flows below it instead of
    // pushing the question out of view.
    if (suggestionsDisabled && last?.role === "assistant") {
      if (questionTop !== null && questionTop <= maxTop) {
        if (anchoredReplyId.current === last.id) return;
        anchoredReplyId.current = last.id;
        scrollWindow(questionTop, "auto");
        setShowScrollBtn(maxTop - questionTop > SCROLL_THRESHOLD);
        return;
      }
      // Following the tail keeps us at the bottom, so it must not swallow the
      // visitor's own scroll: no guard here.
      scrollWindow(el.scrollHeight, "auto", false);
      return;
    }

    // Once the answer is complete: sit at the bottom when the whole exchange
    // fits, otherwise keep the question at the top so the start stays visible.
    // A small overflow still prefers the bottom, where the answer's controls
    // (clarify card, feedback) live.
    const top = questionTop ?? el.scrollHeight;
    if (maxTop - top <= SCROLL_THRESHOLD) {
      scrollWindow(el.scrollHeight, "smooth");
    } else if (questionTop !== null) {
      scrollWindow(questionTop, "auto");
      setShowScrollBtn(true);
    }
  }, [messages, showLeadForm, suggestionsDisabled, scrollWindow]);

  return (
    <div
      className="mento-window"
      ref={windowRef}
      onScroll={handleScroll}
      onClick={handleLinkClick}
    >
      <div className="mento-msg-row mento-msg-row--bot">
        <div className="mento-msg-meta">
          <span className="mento-msg-sender">{config.branding.assistantLabel}</span>{" "}
          <span className="mento-msg-time">{new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true })}</span>
        </div>
        <div className="mento-msg-bot-wrap">
          <BrandLogo className="mento-avatar" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <ChatWelcome
              suggestions={config.welcome.starters}
              onSuggestionClick={onSuggestionClick}
              disabled={suggestionsDisabled || messages.some((m) => m.role === "user")}
            />
          </div>
        </div>
      </div>
      {messages.map((m, index) => (
        <ChatMessage
          key={m.id}
          message={m}
          messageIndex={index}
          onSuggestionClick={onSuggestionClick}
          onClarifySelect={onClarifySelect}
          onConsentSelect={onConsentSelect}
          onFeedback={onFeedback}
          feedbackEnabled={storedMessageSequence(messages, m) !== undefined}
          feedbackDisabled={suggestionsDisabled}
          suggestionsDisabled={suggestionsDisabled}
          activeMessageId={activeMessageId}
        />
      ))}
      {showLeadForm && config.features.leadCapture && (
        <div className="mento-msg-row mento-lead-row mento-msg-row--bot">
          <BrandLogo className="mento-avatar" />
          <div className="mento-bubble mento-bubble--assistant">
            <LeadCaptureForm
              onSubmit={onLeadSubmit}
              onDismiss={onLeadDismiss}
              chatSummary={summarizeConversation(messages)}
              conversationId={conversationId}
            />
          </div>
        </div>
      )}
      {showScrollBtn && (
        <button type="button" className="mento-scroll-bottom" onClick={() => scrollToBottom()} aria-label="Scroll to bottom">
          <LuArrowDown size={18} />
        </button>
      )}
    </div>
  );
}
