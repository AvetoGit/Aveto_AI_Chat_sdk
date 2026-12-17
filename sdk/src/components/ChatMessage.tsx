import React, { useEffect, useRef, useState } from "react";
import { LuThumbsDown, LuThumbsUp } from "react-icons/lu";
import type { ChatMessage as Msg } from "../adapters/types";
import { useWidget } from "../context/WidgetContext";
import BrandLogo from "./BrandLogo";
import CourseRecommendationCard from "./CourseRecommendationCard";
import MarkdownText from "./MarkdownText";
import SuggestionChips from "./SuggestionChips";
import ClarifyChoices from "./ClarifyChoices";
import ConsentChoices from "./ConsentChoices";
import LearningPathCard from "./LearningPathCard";

interface Props {
  message: Msg;
  messageIndex?: number;
  onSuggestionClick?: (text: string) => void;
  onClarifySelect?: (messageId: string, text: string) => void;
  onConsentSelect?: (messageId: string, text: string, accepted: boolean) => void;
  onFeedback?: (message: Msg, helpful: boolean, comment?: string) => Promise<boolean>;
  feedbackEnabled?: boolean;
  feedbackDisabled?: boolean;
  suggestionsDisabled?: boolean;
  activeMessageId?: string | null;
}

type FeedbackStage = "idle" | "sending" | "sent" | "error";

export default function ChatMessage({
  message,
  messageIndex,
  onSuggestionClick,
  onClarifySelect,
  onConsentSelect,
  onFeedback,
  feedbackEnabled,
  feedbackDisabled,
  suggestionsDisabled,
  activeMessageId,
}: Props) {
  const { config } = useWidget();
  const isUser = message.role === "user";
  const time = new Date(message.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  const label = isUser ? config.branding.userLabel : config.branding.assistantLabel;

  const [feedbackStage, setFeedbackStage] = useState<FeedbackStage>("idle");
  const [feedbackChoice, setFeedbackChoice] = useState<boolean | null>(null);
  const [feedbackCommentOpen, setFeedbackCommentOpen] = useState(false);
  const [feedbackComment, setFeedbackComment] = useState("");
  const feedbackRef = useRef<HTMLDivElement>(null);

  // The comment box opens below the fold on tall answers; reveal it so the
  // visitor never has to hunt for the textarea.
  useEffect(() => {
    if (feedbackCommentOpen && feedbackStage !== "sent") {
      feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [feedbackCommentOpen, feedbackStage]);

  const canFeedback =
    !isUser &&
    config.features.feedback &&
    feedbackEnabled &&
    Boolean(onFeedback) &&
    message.content.trim().length > 0;
  const feedbackLocked = feedbackStage === "sending" || feedbackStage === "sent";

  const submitFeedback = async (helpful: boolean, comment?: string) => {
    if (!onFeedback) return;
    setFeedbackChoice(helpful);
    setFeedbackStage("sending");
    const ok = await onFeedback(message, helpful, comment);
    setFeedbackStage(ok ? "sent" : "error");
  };

  const handleHelpful = () => {
    if (feedbackLocked || feedbackDisabled) return;
    setFeedbackChoice(true);
    setFeedbackCommentOpen(true);
  };

  const handleUnhelpful = () => {
    if (feedbackLocked || feedbackDisabled) return;
    setFeedbackChoice(false);
    setFeedbackCommentOpen(true);
  };

  // User turns always render their bubble; assistant turns only when there is text.
  const showBubble = isUser || Boolean(message.content.trim());
  const bubble = showBubble ? (
    <div className={`mento-bubble ${isUser ? "mento-bubble--user" : "mento-bubble--assistant"}`}>
      <div className="mento-bubble-content">
        {isUser ? (
          <span className="mento-user-text">{message.content}</span>
        ) : (
          <MarkdownText text={message.content} />
        )}
      </div>
    </div>
  ) : null;

  return (
    <div
      className={`mento-msg-row ${isUser ? "mento-msg-row--user" : "mento-msg-row--bot"}`}
      data-message-index={messageIndex}
    >
      <div className="mento-msg-meta">
        <span className="mento-msg-sender">{label}</span>{" "}
        <span className="mento-msg-time">{time}</span>
      </div>
      {isUser ? (
        <div className="mento-msg-user-wrap">
          <div className="mento-msg-bubble">{bubble}</div>
        </div>
      ) : (
        <div className="mento-msg-bot-wrap">
          <BrandLogo className="mento-avatar" />
          <div className="mento-msg-bubble">
            {bubble}
            {message.path && <LearningPathCard path={message.path} />}
            {message.courses && message.courses.length > 0 && (
              <CourseRecommendationCard courses={message.courses} />
            )}
            {onClarifySelect && message.clarify && (
              <ClarifyChoices
                clarify={message.clarify}
                onSelect={(text) => onClarifySelect(message.id, text)}
                disabled={suggestionsDisabled || message.clarifyAnswered || message.id !== activeMessageId}
                answered={suggestionsDisabled}
                selectedAnswer={message.clarifyAnswer}
                binary={message.clarify.binary}
              />
            )}
            {onConsentSelect && message.consent && (
              <ConsentChoices
                consent={message.consent}
                onSelect={(text, accepted) => onConsentSelect(message.id, text, accepted)}
                disabled={suggestionsDisabled || message.consentAnswered || message.id !== activeMessageId}
                answered={message.consentAnswered}
                selectedAnswer={message.consentAnswer}
              />
            )}
            {onSuggestionClick && !message.clarify && !message.consent && message.suggestions && message.suggestions.length > 0 && (
              <SuggestionChips
                suggestions={message.suggestions}
                onSelect={onSuggestionClick}
                disabled={suggestionsDisabled || message.id !== activeMessageId || message.clarifyAnswered}
              />
            )}
            {canFeedback && (
              <div className="mento-feedback" aria-live="polite" ref={feedbackRef}>
                {feedbackStage === "sent" ? (
                  <span className="mento-feedback-thanks">Thanks for the feedback.</span>
                ) : feedbackCommentOpen ? (
                  <div className="mento-feedback-form">
                    <span className="mento-feedback-question">
                      {feedbackChoice === false ? "What could be better? (optional)" : "What went well? (optional)"}
                    </span>
                    <textarea
                      className="mento-feedback-input"
                      rows={2}
                      maxLength={2000}
                      placeholder="Tell us more (optional)"
                      aria-label={feedbackChoice === false ? "What could be better?" : "What went well?"}
                      value={feedbackComment}
                      onChange={(event) => setFeedbackComment(event.target.value)}
                      disabled={feedbackStage === "sending"}
                      autoFocus
                    />
                    <div className="mento-feedback-actions">
                      <button
                        type="button"
                        className="mento-feedback-send"
                        onClick={() => void submitFeedback(feedbackChoice === true, feedbackComment)}
                        disabled={feedbackStage === "sending" || !feedbackComment.trim()}
                      >
                        Send feedback
                      </button>
                      <button
                        type="button"
                        className="mento-feedback-skip"
                        onClick={() => void submitFeedback(feedbackChoice === true)}
                        disabled={feedbackStage === "sending"}
                        title="Send the rating without a comment"
                      >
                        Skip comment
                      </button>
                    </div>
                    {feedbackStage === "error" && (
                      <span className="mento-feedback-error">
                        Couldn&apos;t send. Please try again.
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <span className="mento-feedback-question">Was this answer helpful?</span>
                    <div className="mento-feedback-buttons">
                      <div className="mento-tip mento-tip--send">
                        <button
                          type="button"
                          className="mento-feedback-btn"
                          aria-label="This answer was helpful"
                          onClick={handleHelpful}
                          disabled={feedbackDisabled}
                        >
                          <LuThumbsUp size={12} aria-hidden />
                        </button>
                        <span className="mento-tip-bubble" aria-hidden="true">Helpful</span>
                      </div>
                      <div className="mento-tip mento-tip--send">
                        <button
                          type="button"
                          className="mento-feedback-btn"
                          aria-label="This answer was not helpful"
                          onClick={handleUnhelpful}
                          disabled={feedbackDisabled}
                        >
                          <LuThumbsDown size={14} aria-hidden />
                        </button>
                        <span className="mento-tip-bubble" aria-hidden="true">Not helpful</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>

  );
}
