import React from "react";
import type { LeadPayload } from "../adapters/types";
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
export default function LeadCaptureForm({ onDismiss, onSubmit, chatSummary, conversationId }: LeadCaptureFormProps): React.JSX.Element;
export {};
