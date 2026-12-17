/**
 * Splits assistant reply text into visible markdown and structured UI payloads.
 *
 * <<<SUGGESTIONS>>> / <<<CLARIFY>>> / <<<PATH>>> / <<<COURSES>>> / <<<CONSENT>>>
 */
export declare const SUGGESTIONS_START = "<<<SUGGESTIONS>>>";
export declare const SUGGESTIONS_END = "<<<END_SUGGESTIONS>>>";
export declare const CLARIFY_START = "<<<CLARIFY>>>";
export declare const CLARIFY_END = "<<<END_CLARIFY>>>";
export declare const PATH_START = "<<<PATH>>>";
export declare const PATH_END = "<<<END_PATH>>>";
export declare const COURSES_START = "<<<COURSES>>>";
export declare const COURSES_END = "<<<END_COURSES>>>";
export declare const CONSENT_START = "<<<CONSENT>>>";
export declare const CONSENT_END = "<<<END_CONSENT>>>";
/** Labels used when a reply asks for form consent in prose instead of a CONSENT block. */
export declare const CONSENT_YES = "Yes";
export declare const CONSENT_NO = "No";
export type ClarifyPrompt = {
    question: string;
    options: string[];
    /** Two fixed choices, with no free-text option and no skip. */
    binary?: boolean;
};
export type PathStep = {
    name: string;
    url?: string | null;
    blurb?: string;
};
export type LearningPath = {
    title: string;
    summary?: string;
    steps: PathStep[];
    alts?: PathStep[];
};
export type CourseItem = {
    name: string;
    url?: string | null;
    blurb?: string;
};
/** Selectable yes/no before the contact form. `yes` accepts and opens the form. */
export type ConsentPrompt = {
    question: string;
    yes: string;
    no: string;
};
export type ParsedReply = {
    content: string;
    suggestions: string[];
    clarify: ClarifyPrompt | null;
    path: LearningPath | null;
    courses: CourseItem[];
    consent: ConsentPrompt | null;
};
/** When the model asks in a sentence instead of a CONSENT block, still offer Yes / No. */
export declare function inferFormConsent(content: string): ConsentPrompt | null;
/** @deprecated Prefer splitReply */
export declare function splitSuggestions(text: string): {
    content: string;
    suggestions: string[];
};
export declare function splitReply(text: string): ParsedReply;
