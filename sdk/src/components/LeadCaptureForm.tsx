import React, { useState, useEffect } from "react";
import type { LeadPayload, LeadResponse } from "../adapters/types";
import { storedConversationId } from "../services/chatSession";
import { useWidget } from "../context/WidgetContext";

interface LeadCaptureFormProps {
  onDismiss?: () => void;
  onSubmit?: (data: LeadPayload) => void;
  chatSummary?: string;
  conversationId?: string | null;
}

export interface LeadFormData {
  fullname: string;
  phone_number: string;
  email: string;
  organization: string;
  consent: boolean;
}

export default function LeadCaptureForm({ onDismiss, onSubmit, chatSummary, conversationId }: LeadCaptureFormProps) {
  const { config, adapter, namespace, emit } = useWidget();
  const [form, setForm] = useState<LeadFormData>({
    fullname: "",
    phone_number: "",
    email: "",
    organization: "",
    consent: false,
  });
  const [errors, setErrors] = useState<Partial<Record<keyof LeadFormData, string>>>({});
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");

  const formatPhone = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 10);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  };

  const validate = () => {
    const e: Partial<Record<keyof LeadFormData, string>> = {};
    if (!form.fullname.trim()) e.fullname = "required";
    else if (form.fullname.trim().length < 3) e.fullname = "min";
    if (!form.phone_number.trim()) e.phone_number = "required";
    else if (!/^\d{3}-\d{3}-\d{4}$/.test(form.phone_number)) e.phone_number = "invalid";
    if (!form.email.trim()) e.email = "required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) e.email = "invalid";
    if (!form.organization.trim()) e.organization = "required";
    else if (form.organization.trim().length < 3) e.organization = "min";
    if (!form.consent) e.consent = "required";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleChange = (field: keyof LeadFormData) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = field === "phone_number" ? formatPhone(e.target.value) : e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleConsent = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, consent: e.target.checked }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setStatus("loading");
    try {
      const payload: LeadPayload = {
        fullname: form.fullname.trim(),
        email: form.email.trim(),
        organization: form.organization.trim() || undefined,
        phone_number: form.phone_number.trim() || undefined,
        chat_summary: chatSummary,
        conversation_id: conversationId ?? storedConversationId(namespace) ?? undefined,
        consent: true,
      };

      if (!adapter.submitLead) throw new Error("The configured adapter does not support lead submission.");
      const result: LeadResponse = await adapter.submitLead(payload);

      if (result.saved) {
        setStatus("success");
        onSubmit?.(payload);
      } else {
        setStatus("error");
        emit("error", { error: new Error("Lead was not saved"), message: "Lead was not saved", source: "lead" });
      }
    } catch (err) {
      console.error("[LeadCaptureForm] Submit failed:", err);
      setStatus("error");
      emit("error", {
        error: err,
        message: err instanceof Error ? err.message : "Lead submission failed",
        source: "lead",
      });
    }
  };

  useEffect(() => {
    if (status !== "success") return;
    const t = setTimeout(() => onDismiss?.(), 2500);
    return () => clearTimeout(t);
  }, [status, onDismiss]);

  if (status === "success") {
    return (
      <div className="mento-lead-form mento-lead-form--success" onClick={() => onDismiss?.()}>
        <p>Thank you! Our team will contact you shortly.</p>
        {onDismiss && (
          <button
            type="button"
            className="mento-lead-dismiss"
            onClick={(e) => {
              e.stopPropagation();
              onDismiss?.();
            }}
          >
            Close
          </button>
        )}
      </div>
    );
  }

  const field = (label: string, name: keyof LeadFormData, type: string, placeholder: string) => (
    <div className="mento-lead-field">
      <label className="mento-lead-label" htmlFor={`lead-${name}`}>
        {label} <span className="mento-lead-required">*</span>
      </label>
      <input
        id={`lead-${name}`}
        className={`mento-lead-input ${errors[name] ? "mento-lead-input--error" : ""}`}
        type={type}
        name={name}
        value={form[name] as string}
        onChange={handleChange(name)}
        placeholder={placeholder}
        maxLength={50}
        aria-invalid={!!errors[name]}
        aria-required="true"
      />
    </div>
  );

  return (
    <form className="mento-lead-form" onSubmit={handleSubmit} noValidate>
      <h3 className="mento-lead-form__title">Connect with an Advisor</h3>
      <p className="mento-lead-form__desc">Share your contact info and we&apos;ll get in touch.</p>

      {field("Full Name", "fullname", "text", "John Doe")}
      {field("Phone Number", "phone_number", "tel", "123-456-7890")}
      {field("Work Email", "email", "email", "name@agency.gov")}
      {field("Agency / Organization", "organization", "text", "Agency / Organization")}

      <div className="mento-lead-form__consent">
        <label className={`mento-lead-consent ${errors.consent ? "mento-lead-consent--error" : ""}`}>
          <input
            type="checkbox"
            checked={form.consent}
            onChange={handleConsent}
            aria-invalid={!!errors.consent}
            aria-required="true"
            className={errors.consent ? "mento-lead-checkbox--error" : ""}
          />
          <span>
            I agree {config.branding.organization} may use my info to respond.{" "}
            <a
              href={config.branding.privacyPolicyUrl}
              className="mento-lead-link"
              target="_blank"
              rel="noopener noreferrer"
            >
              Privacy Policy
            </a>
          </span>
        </label>
      </div>

      {status === "error" && (
        <div className="mento-lead-form__error" role="alert">
          Something went wrong. Please try again.
        </div>
      )}

      <div className="mento-lead-form__actions">
        <button type="submit" className="mento-lead-submit" disabled={status === "loading"}>
          {status === "loading" ? "..." : "Submit"}
        </button>
        {onDismiss && (
          <button type="button" className="mento-lead-dismiss" onClick={onDismiss}>
            Later
          </button>
        )}
      </div>
    </form>
  );
}
