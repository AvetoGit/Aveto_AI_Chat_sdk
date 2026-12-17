'use client'
import React, { useState, useEffect, useRef } from "react";
import { createMessage, streamChat, ChatHttpError, storedMessageSequence } from "../services/chatbot.service";
import type { ChatMessage } from "../adapters/types";
import { splitReply } from "../services/parseSuggestions";
import type { ClarifyPrompt, ConsentPrompt, CourseItem, LearningPath } from "../services/parseSuggestions";
import { chatMetadata, useChatSession } from "../services/chatSession";
import ChatHeader from "./ChatHeader";
import ChatWindow from "./ChatWindow";
import TypingIndicator from "./TypingIndicator";
import ChatInput from "./ChatInput";
import { playNotificationSound, playSendSound } from "../services/chatbot.audio";
import ChatToast from "./ChatToast";
import { useChatPersistence } from "../hooks/useChatPersistence";
import { useWidget } from "../context/WidgetContext";

const SUPPORT_MESSAGE = "I want to contact support";

// The model sometimes says the form is open (or asks the visitor to complete it)
// without calling show_lead_form, e.g. after the form was dismissed once.
// Detect those invitations so the form still appears instead of a dead end.
const FORM_INVITE =
  /\bform\b[^.\n]{0,40}\b(?:is|is\s+now)\s+open\b|\b(?:opened|opening|displayed|showing)\b[^.\n]{0,30}\bform\b|\b(?:complete|fill(?:\s+(?:in|out))?|submit)\b[^.\n]{0,40}\bform\b/i;

// A visitor may ask for the form again after dismissing it. Open it right away
// instead of waiting for the model to repeat the tool call.
const FORM_REQUEST =
  /\b(?:open|show|display|reopen|send|resend)\b[^.\n]{0,40}\bform\b|\bform\b[^.\n]{0,20}\b(?:again|reopen)\b|\b(?:fill|complete|submit)\s+(?:out\s+|in\s+)?(?:the\s+)?(?:short\s+)?(?:follow-up\s+)?form\b/i;

// Do not treat a refusal ("don't show the form") as a request to open it.
const FORM_REFUSAL =
  /\b(?:don'?t|do\s+not|never)\b[^.\n]{0,30}\b(?:open|show|display|send|fill|complete|submit)\b[^.\n]{0,20}\bform\b/i;

const LEAD_SAVED_TEXT = "Thank you! Our team will get in touch with you.\n\nIs there anything else you'd like to explore? Feel free to continue!";

function historyHasSavedLead(messages: ChatMessage[]): boolean {
  return messages.some(
    (message) =>
      message.role === "assistant" && message.content.toLowerCase().includes("Thank you! Our team will get in touch with you.")
  );
}

function applyParsedReply(
  raw: string,
  suggestionsFromEvent?: string[],
  clarifyFromEvent?: ClarifyPrompt | null,
  pathFromEvent?: LearningPath | null,
  coursesFromEvent?: CourseItem[] | null,
  consentFromEvent?: ConsentPrompt | null,
  hideFormConsent?: boolean
): Pick<ChatMessage, "content" | "suggestions" | "clarify" | "path" | "courses" | "consent"> {
  const hideConsent = hideFormConsent || clarifyFromEvent?.binary;
  const parsed = splitReply(raw);
  return {
    content: parsed.content,
    suggestions: suggestionsFromEvent?.length ? suggestionsFromEvent : parsed.suggestions,
    clarify: clarifyFromEvent ?? parsed.clarify ?? undefined,
    path: pathFromEvent ?? parsed.path ?? undefined,
    courses: coursesFromEvent?.length ? coursesFromEvent : parsed.courses.length ? parsed.courses : undefined,
    consent: hideConsent ? undefined : consentFromEvent ?? parsed.consent ?? undefined,
  };
}

const getInitialMessages = () => [];

export default function Chatbot({ onClose, onMinimize }: { onClose?: () => void; onMinimize?: () => void; }) {
  const { config, adapter, emit, track, namespace } = useWidget();
  const { messages, setMessages, resetChat } = useChatPersistence(getInitialMessages, {
    namespace,
    enabled: config.features.persistence,
  });
  // Server-side conversation used to persist the transcript (HttpOnly cookie).
  const {
    conversationId,
    ensure: ensureSession,
    rotate: rotateSession,
    setConversationId: adoptConversationId,
  } = useChatSession({
    adapter,
    enabled: config.features.sessions,
    namespace,
    metadata: chatMetadata,
    onStarted: (id) => emit("conversation-started", { conversationId: id }),
    onEnded: (id) => emit("conversation-ended", { conversationId: id }),
    onError: (error) =>
      emit("error", {
        error,
        message: error instanceof Error ? error.message : "Session request failed",
        source: "session",
      }),
  });
  // True from the moment a message is sent until the reply has fully streamed in.
  const [isBusy, setIsBusy] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const soundMutedRef = useRef(soundMuted);
  soundMutedRef.current = soundMuted;

  // Tracks whether a Yes/No consent question is currently pending an answer.
  const [pendingConsent, setPendingConsent] = useState(false);

  // Watch messages for new Yes/No consent prompts and update pendingConsent.
  useEffect(() => {
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (
      last &&
      ((last.consent && !last.consentAnswered) ||
        (last.clarify?.binary && !last.clarifyAnswered))
    ) {
      setPendingConsent(true);
    } else {
      setPendingConsent(false);
    }
  }, [messages]);
  const abortRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const leadFormShownRef = useRef(false);
  // Once a lead is submitted, do not reopen the form for this chat.
  const leadSubmittedRef = useRef(false);
  const [showPopup, setShowPopup] = useState(false);
  const [isMaximized, setIsMaximized] = useState(true);

  useEffect(() => () => {
    abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!showPopup) return;
    const close = () => setShowPopup(false);
    const t = setTimeout(close, 4000);
    const attach = () => {
      document.addEventListener("click", close, true);
      document.addEventListener("keydown", close, true);
      document.addEventListener("input", close, true);
    };
    const at = setTimeout(attach, 0);
    return () => {
      clearTimeout(t);
      clearTimeout(at);
      document.removeEventListener("click", close, true);
      document.removeEventListener("keydown", close, true);
      document.removeEventListener("input", close, true);
    };
  }, [showPopup]);

  // After a response finishes, enable suggestions only for the latest assistant message that has them.
  useEffect(() => {
    if (isBusy) return;
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    setActiveMessageId(last ? last.id : null);
  }, [messages, isBusy]);

  const handleSoundToggle = () => {
    const next = !soundMutedRef.current;
    track("chat_sound_toggle", { muted: next });
    setSoundMuted(next);
  };

  const handleNewChat = () => {
    if (isBusy) return;
    track("chat_new");
    abortRef.current?.abort();
    resetChat();
    // A fresh chat starts with no lead form and no submitted-lead memory.
    setShowLeadForm(false);
    leadFormShownRef.current = false;
    leadSubmittedRef.current = false;
    // End the stored conversation and create a fresh session for the new chat.
    if (config.features.sessions) void rotateSession();
    else adoptConversationId(null);
  };

  const handleMinimize = () => {
    const next = !isMaximized;
    track("chat_resize", { maximized: next });
    setIsMaximized(next);
  };

  const handleClose = () => {
    track("chat_close");
    onClose?.();
  };

  const notify = () => {
    if (config.features.sound && !soundMutedRef.current) playNotificationSound();
  };

  const handleDownload = () => {
    track("chat_download");
    const transcript = messages
      .map((m) => {
        const d = new Date(m.timestamp);
        const pad = (n: number) => String(n).padStart(2, "0");
        const dt = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        return `[${dt}] ${m.role === "user" ? config.branding.userLabel : config.branding.assistantLabel}:\n${m.content}`;
      })
      .join("\n\n");
    const blob = new Blob([transcript], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug =
      (config.branding.brandName || config.title || "chat")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "chat";
    a.href = url;
    a.download = `${slug}-conversation-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLeadFormSubmit = () => {
    leadSubmittedRef.current = true;
    setShowLeadForm(false);
    setShowPopup(true);
    setMessages((prev) => [...prev, createMessage("assistant", LEAD_SAVED_TEXT)]);
  };

  const handleLeadFormDismiss = () => {
    setShowLeadForm(false);
  };

  const handleFeedback = async (
    message: ChatMessage,
    helpful: boolean,
    comment?: string
  ): Promise<boolean> => {
    const activeConversationId = await ensureSession();
    if (!activeConversationId) return false;
    const sequence = storedMessageSequence(messagesRef.current, message);
    const trimmed = comment?.trim().slice(0, 2000);
    try {
      if (!adapter.submitFeedback) return false;
      const ok = await adapter.submitFeedback({
        conversation_id: activeConversationId,
        ...(sequence ? { message_sequence: sequence } : {}),
        helpful,
        ...(trimmed ? { comment: trimmed } : {}),
      });
      if (!ok) return false;
      track("feedback_submitted", { helpful });
      return true;
    } catch (error) {
      emit("error", {
        error,
        message: error instanceof Error ? error.message : "Feedback submission failed",
        source: "feedback",
      });
      return false;
    }
  };

  const handleClarifySelect = (messageId: string, text: string) => {
    if (isBusy) return;
    track("clarify_choice");
    setPendingConsent(false);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? { ...m, clarifyAnswered: true, clarifyAnswer: text }
          : m
      )
    );
    // Keep the ref in sync before send builds history from it.
    messagesRef.current = messagesRef.current.map((m) =>
      m.id === messageId ? { ...m, clarifyAnswered: true, clarifyAnswer: text } : m
    );
    void handleSend(text, "clarify");
  };

  const handleConsentSelect = (messageId: string, text: string, accepted: boolean) => {
    if (isBusy) return;
    track("consent_choice", { accepted });
    setPendingConsent(false);
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, consentAnswered: true, consentAnswer: text } : m
      )
    );
    messagesRef.current = messagesRef.current.map((m) =>
      m.id === messageId ? { ...m, consentAnswered: true, consentAnswer: text } : m
    );
    // Yes opens the form immediately; the reply can acknowledge it without another typed step.
    if (accepted && !leadSubmittedRef.current && config.features.leadCapture) {
      leadFormShownRef.current = true;
      setShowLeadForm(true);
      void handleSend(text, "consent", { keepLeadForm: true });
      return;
    }
    void handleSend(text, "consent");
  };

  const handleSend = async (
    text: string,
    via: "input" | "suggestion" | "clarify" | "consent" = "input",
    options?: { keepLeadForm?: boolean }
  ) => {
    if (isBusy) return;
    if (historyHasSavedLead(messagesRef.current)) leadSubmittedRef.current = true;
    setActiveMessageId(null);
    if (!options?.keepLeadForm) {
      // Dismiss lead form and disable previous suggestions as soon as the user starts chatting.
      setShowLeadForm(false);
      // A new turn may legitimately offer the form again.
      leadFormShownRef.current = false;
    }
    if (
      config.features.leadCapture &&
      (text.trim().toLowerCase() === SUPPORT_MESSAGE || text.trim().toLowerCase().includes("contact support"))
    ) {
      track("support_request");
      setShowLeadForm(true);
      return;
    }
    // The visitor asked for the form again (for example, after dismissing it):
    // show it immediately rather than depending on the next model turn to do so.
    if (
      config.features.leadCapture &&
      !leadSubmittedRef.current &&
      !FORM_REFUSAL.test(text) &&
      FORM_REQUEST.test(text)
    ) {
      leadFormShownRef.current = true;
      setShowLeadForm(true);
    }
    track("chat_message_sent", { via });
    const userMsg = createMessage("user", text);
    emit("message-sent", {
      message: {
        id: userMsg.id,
        role: "user",
        content: userMsg.content,
        timestamp: userMsg.timestamp.toISOString(),
      },
      via,
    });
    const history = [...messagesRef.current, userMsg];
    if (config.features.sound && !soundMutedRef.current) playSendSound();
    setMessages(history);
    setIsBusy(true);
    setIsThinking(true);
    setStatus(null);
    const controller = new AbortController();
    abortRef.current = controller;
    let assistantId: string | null = null;
    let assistantTimestamp: string | null = null;
    let rawAnswer = "";
    let eventSuggestions: string[] | undefined;
    let eventClarify: ClarifyPrompt | null | undefined;
    let eventConsent: ConsentPrompt | null | undefined;
    let eventPath: LearningPath | null | undefined;
    let eventCourses: CourseItem[] | null | undefined;

    const skipConsentNow = () =>
      historyHasSavedLead(messagesRef.current) ||
      messagesRef.current.some((m) => m.consentAnswered || (m.clarify?.binary && m.clarifyAnswered));

    const syncAssistant = (
      raw: string,
      suggestions?: string[],
      clarify?: ClarifyPrompt | null,
      path?: LearningPath | null,
      courses?: CourseItem[] | null,
      consent?: ConsentPrompt | null
    ) => {
      const parsed = applyParsedReply(
        raw,
        suggestions,
        clarify,
        path,
        courses,
        consent,
        skipConsentNow()
      );
      const id = assistantId;
      if (!id) return parsed;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id
            ? {
                ...m,
                content: parsed.content,
                suggestions: parsed.suggestions?.length ? parsed.suggestions : undefined,
                clarify: parsed.clarify,
                path: parsed.path,
                courses: parsed.courses,
                consent: parsed.consent,
              }
            : m
        )
      );
      return parsed;
    };

    try {
      // The session id lives in sessionStorage; creating it may take a moment
      // on the first turn. Without one the reply still streams, just unpersisted.
      let activeConversationId = await ensureSession();
      await streamChat(
        adapter,
        history,
        {
          onStatus: (s) => setStatus(s),
          onResponse: (response) => {
            if (response.conversationId && response.conversationId !== activeConversationId) {
              activeConversationId = response.conversationId;
              adoptConversationId(response.conversationId);
              emit("conversation-started", { conversationId: response.conversationId });
            }
          },
          onToken: (token) => {
            rawAnswer += token;
            if (assistantId === null) {
              // First token: swap the typing indicator for a live message.
              const parsed = applyParsedReply(
                rawAnswer,
                eventSuggestions,
                eventClarify,
                eventPath,
                eventCourses,
                eventConsent,
                skipConsentNow()
              );
              const assistantMsg = createMessage(
                "assistant",
                parsed.content,
                parsed.courses,
                parsed.suggestions?.length ? parsed.suggestions : undefined,
                parsed.clarify,
                parsed.path,
                parsed.consent
              );
              assistantId = assistantMsg.id;
              assistantTimestamp = assistantMsg.timestamp.toISOString();
              setIsThinking(false);
              setStatus(null);
              notify();
              setMessages((prev) => [...prev, assistantMsg]);
            } else {
              syncAssistant(rawAnswer, eventSuggestions, eventClarify, eventPath, eventCourses, eventConsent);
            }
          },
          onSuggestions: (items) => {
            eventSuggestions = items;
            syncAssistant(rawAnswer, items, eventClarify, eventPath, eventCourses, eventConsent);
          },
          onClarify: (clarify) => {
            eventClarify = clarify;
            if (clarify.binary) eventConsent = undefined;
            syncAssistant(
              rawAnswer,
              eventSuggestions,
              clarify,
              eventPath,
              eventCourses,
              clarify.binary ? undefined : eventConsent
            );
          },
          onConsent: (consent) => {
            if (historyHasSavedLead(messagesRef.current)) return;
            eventConsent = consent;
            syncAssistant(rawAnswer, eventSuggestions, eventClarify, eventPath, eventCourses, consent);
          },
          onPath: (path) => {
            eventPath = path;
            syncAssistant(rawAnswer, eventSuggestions, eventClarify, path, eventCourses, eventConsent);
          },
          onCourses: (courses) => {
            eventCourses = courses;
            syncAssistant(rawAnswer, eventSuggestions, eventClarify, eventPath, courses, eventConsent);
          },
          onShowLeadForm: () => {
            if (!config.features.leadCapture) return;
            if (historyHasSavedLead(messagesRef.current)) leadSubmittedRef.current = true;
            if (leadSubmittedRef.current || leadFormShownRef.current) return;
            leadFormShownRef.current = true;
            setShowLeadForm(true);
          },
        },
        controller.signal,
        {
          conversationId: activeConversationId,
          metadata: chatMetadata(),
          maxHistoryMessages: config.maxHistoryMessages,
          maxContentLength: config.maxContentLength,
        }
      );
      // Final pass so structured blocks are cleaned even if no SSE metadata arrived.
      const finalParsed = syncAssistant(
        rawAnswer,
        eventSuggestions,
        eventClarify,
        eventPath,
        eventCourses,
        eventConsent
      );
      if (assistantId) {
        emit("message-received", {
          message: {
            id: assistantId,
            role: "assistant",
            content: finalParsed.content,
            timestamp: assistantTimestamp ?? new Date().toISOString(),
            ...(finalParsed.suggestions?.length ? { suggestions: finalParsed.suggestions } : {}),
            ...(finalParsed.courses?.length ? { courses: finalParsed.courses } : {}),
            ...(finalParsed.clarify ? { clarify: finalParsed.clarify } : {}),
            ...(finalParsed.consent ? { consent: finalParsed.consent } : {}),
            ...(finalParsed.path ? { path: finalParsed.path } : {}),
          },
          conversationId: activeConversationId ?? null,
        });
      }
      // No form signal arrived, but the reply says the form is open (or asks the
      // visitor to complete it): keep that promise instead of a dead end.
      // A consent question mentions the form but should not open it until they choose Yes.
      const offeringConsent = Boolean(splitReply(rawAnswer).consent);
      if (
        config.features.leadCapture &&
        !offeringConsent &&
        !leadSubmittedRef.current &&
        !leadFormShownRef.current &&
        FORM_INVITE.test(rawAnswer)
      ) {
        leadFormShownRef.current = true;
        setShowLeadForm(true);
      }
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      if (error instanceof ChatHttpError && error.status === 409) {
        // The stored conversation was ended server-side (or expired). Start a
        // fresh one and ask the visitor to resend; the next turn is stored in it.
        if (config.features.sessions) void rotateSession();
        setMessages((prev) => [
          ...prev,
          createMessage("assistant", config.errors.sessionEndedMessage),
        ]);
        return;
      }
      console.error("Chat request failed:", error);
      emit("error", {
        error,
        message: error instanceof Error ? error.message : "Chat request failed",
        source: "chat",
      });
      const id = assistantId;
      if (id) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === id ? { ...m, content: `${m.content}${config.errors.interruptedSuffix}` } : m
          )
        );
      } else {
        setMessages((prev) => [...prev, createMessage("assistant", config.errors.connectionMessage)]);
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setIsThinking(false);
      setStatus(null);
      setIsBusy(false);
    }
  };

  return (
    <div className={`mento-container mento-floating-window ${isMaximized ? "mento-floating-window--max" : "mento-floating-window--min"}`}>
      <ChatHeader
        onMinimize={handleMinimize}
        onClose={onClose ? handleClose : undefined}
        isMaximized={isMaximized}
        onSoundToggle={handleSoundToggle}
        soundMuted={soundMuted}
        onDownload={handleDownload}
        onNewChat={handleNewChat}
        disabled={isBusy}
      />
      <ChatWindow
        messages={messages}
        conversationId={conversationId}
        showLeadForm={showLeadForm}
        onLeadSubmit={handleLeadFormSubmit}
        onLeadDismiss={handleLeadFormDismiss}
        onSuggestionClick={(text) => handleSend(text, "suggestion")}
        onClarifySelect={handleClarifySelect}
        onConsentSelect={handleConsentSelect}
        onFeedback={handleFeedback}
        suggestionsDisabled={isBusy}
        activeMessageId={activeMessageId}
      />
      {showPopup && (
        <ChatToast message="Thank you! Our team will get in touch with you." onClose={() => setShowPopup(false)} />
      )}
      {isThinking && <TypingIndicator status={status} />}
      <ChatInput onSend={(text) => handleSend(text, "input")} disabled={isBusy || pendingConsent} />
    </div>
  );
}
