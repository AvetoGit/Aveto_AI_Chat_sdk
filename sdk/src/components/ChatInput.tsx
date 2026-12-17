import React, { useState, useRef, KeyboardEvent, useEffect } from "react";
import { LuSend, LuSmile, LuUpload, LuMic, LuX } from "react-icons/lu";
import EmojiPicker from "emoji-picker-react";
import { useWidget } from "../context/WidgetContext";
import { eventPathIncludes } from "../utils/dom";

interface Props {
  onSend: (text: string) => void | Promise<void>;
  onTyping?: () => void;
  disabled?: boolean;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

const getSpeechRecognition = (): (new () => SpeechRecognitionLike) | undefined => {
  if (typeof window === "undefined") return undefined;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition;
};

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function ChatInput({ onSend, onTyping, disabled = false }: Props) {
  const { config } = useWidget();
  const { features, fileAttachments, placeholder } = config;
  const maxLength = features.maxLength;

  const [value, setValue] = useState("");
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [multiLine, setMultiLine] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const lastHeightRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const dictationBaseRef = useRef("");
  const dictationFinalRef = useRef("");

  const isDisabled = disabled || sending;
  const canSend = Boolean(value.trim() || attachment);

  useEffect(() => { if (!isDisabled) textareaRef.current?.focus(); }, [isDisabled]);

  useEffect(() => { setMicSupported(Boolean(getSpeechRecognition())); }, []);

  useEffect(() => () => { recognitionRef.current?.abort(); }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (!eventPathIncludes(e, pickerRef.current)) setShowEmoji(false);
    };
    if (showEmoji) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showEmoji]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value.slice(0, maxLength));
    onTyping?.();
    const el = e.target;
    const style = getComputedStyle(el);
    const lineHeight = parseInt(style.lineHeight, 10) || 20;
    const paddingV = (parseInt(style.paddingTop) || 0) + (parseInt(style.paddingBottom) || 0);
    const singleLineHeight = lineHeight + paddingV;
    const isMulti = el.scrollHeight > singleLineHeight + 2 || el.value.includes("\n");
    setMultiLine((prev) => {
      if (isMulti) return true;
      if (el.value.trim() === "") return false;
      if (el.scrollHeight <= singleLineHeight) return false;
      return prev;
    });
    if (isMulti) {
      const next = Math.ceil(el.scrollHeight);
      if (lastHeightRef.current !== next) {
        lastHeightRef.current = next;
        el.style.height = `${next}px`;
      }
    } else {
      el.style.height = "";
      lastHeightRef.current = null;
    }
  };

  const insertEmoji = (emoji: string) => {
    const ta = textareaRef.current;
    const start = ta?.selectionStart ?? value.length;
    const end = ta?.selectionEnd ?? value.length;
    const next = (value.slice(0, start) + emoji + value.slice(end)).slice(0, maxLength);
    setValue(next);
    onTyping?.();
    requestAnimationFrame(() => {
      ta?.focus();
      const pos = Math.min(start + emoji.length, next.length);
      ta?.setSelectionRange(pos, pos);
    });
  };

  const handleFilePick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (!file) return;
    const limit = fileAttachments.maxSizeBytes;
    if (limit && file.size > limit) {
      setAttachment(null);
      setAttachmentError(`File is too large. Maximum size is ${formatBytes(limit)}.`);
      return;
    }
    setAttachmentError(null);
    setAttachment(file);
    try {
      fileAttachments.onAttach?.(file);
    } catch (error) {
      console.error("Attachment callback failed:", error);
    }
  };

  const toggleDictation = () => {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    const Recognition = getSpeechRecognition();
    if (!Recognition) return;
    const recognition = new Recognition();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    dictationBaseRef.current = value ? `${value} ` : "";
    dictationFinalRef.current = "";
    recognition.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) dictationFinalRef.current += result[0].transcript;
        else interim += result[0].transcript;
      }
      setValue((dictationBaseRef.current + dictationFinalRef.current + interim).slice(0, maxLength));
      onTyping?.();
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const submit = async () => {
    recognitionRef.current?.stop();
    const text = value.trim();
    const attachNote = attachment ? `Attached file: ${attachment.name}` : "";
    const payload = [text, attachNote].filter(Boolean).join("\n\n");
    if (!payload || isDisabled) return;
    setSending(true);
    try {
      setValue("");
      setMultiLine(false);
      setAttachment(null);
      setAttachmentError(null);
      if (textareaRef.current) textareaRef.current.style.height = "auto";
      await onSend(payload);
    } catch (error) {
      console.error("Message sending failed:", error);
    } finally {
      setSending(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="mento-composer">
      {attachmentError && (
        <div className="mento-attachment-error" role="alert">
          {attachmentError}
        </div>
      )}
      {attachment && (
        <div className="mento-attachment-row">
          <span className="mento-attachment-chip">
            <LuUpload size={13} />
            <span className="mento-attachment-name">{attachment.name}</span>
            <span className="mento-attachment-size">{formatBytes(attachment.size)}</span>
            <button type="button" onClick={() => setAttachment(null)} aria-label="Remove attachment">
              <LuX size={13} />
            </button>
          </span>
        </div>
      )}
      <div className="mento-input-container" style={{ position: "relative" }}>
        <div className={`mento-input-wrap${multiLine ? " is-multiline" : ""}`}>
          <textarea
            ref={textareaRef}
            className="mento-input"
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={isDisabled}
            rows={1}
            maxLength={maxLength}
          />

          {features.attachments && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                hidden
                accept={fileAttachments.accept}
                onChange={handleFileChange}
              />
              <div className="mento-tip mento-tip--send">
                <button
                  type="button"
                  className="mento-emoji-btn"
                  onClick={handleFilePick}
                  disabled={isDisabled}
                  aria-label="Upload file"
                >
                  <LuUpload size={20} color="#666" />
                </button>
                <span className="mento-tip-bubble">Attach file</span>
              </div>
            </>
          )}

          {features.voiceInput && (
            <div className="mento-tip mento-tip--send">
              <button
                type="button"
                className={`mento-emoji-btn ${listening ? " is-listening" : ""}`}
                onClick={toggleDictation}
                disabled={isDisabled || !micSupported}
                aria-label={listening ? "Stop voice input" : "Voice input"}
                aria-pressed={listening}
              >
                <LuMic size={20} color={listening ? "#c5273f" : "#666"} />
              </button>
              <span className="mento-tip-bubble">
                {micSupported
                  ? listening
                    ? "Stop voice input"
                    : "Voice input"
                  : "Voice input isn't supported in this browser"}
              </span>
            </div>
          )}

          {features.emojiPicker && (
            <div className="mento-tip mento-tip--send">
              <button
                type="button"
                className="mento-emoji-btn"
                onClick={() => setShowEmoji((v) => !v)}
                aria-label="Emoji"
              >
                <LuSmile size={20} color="#666" />
              </button>
              <span className="mento-tip-bubble">Emoji</span>
              {showEmoji && (
                <div
                  ref={pickerRef}
                  style={{ position: "absolute", bottom: "100%", right: 0, marginBottom: 8, zIndex: 1000 }}
                >
                  <EmojiPicker
                    onEmojiClick={(emojiData) => insertEmoji(emojiData.emoji)}
                    width={320}
                    height={380}
                    previewConfig={{ showPreview: false }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
        <div className="mento-tip mento-tip--send ">
          <button
            type="button"
            className="mento-send-btn"
            onClick={submit}
            disabled={isDisabled || !canSend}
            aria-label="Send"
          >
            <LuSend size={22} />
          </button>
          <span className="mento-tip-bubble">Send</span>
        </div>
      </div>
    </div>
  );
}
