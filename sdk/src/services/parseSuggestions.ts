/**
 * Splits assistant reply text into visible markdown and structured UI payloads.
 *
 * <<<SUGGESTIONS>>> / <<<CLARIFY>>> / <<<PATH>>> / <<<COURSES>>> / <<<CONSENT>>>
 */

export const SUGGESTIONS_START = "<<<SUGGESTIONS>>>";
export const SUGGESTIONS_END = "<<<END_SUGGESTIONS>>>";
export const CLARIFY_START = "<<<CLARIFY>>>";
export const CLARIFY_END = "<<<END_CLARIFY>>>";
export const PATH_START = "<<<PATH>>>";
export const PATH_END = "<<<END_PATH>>>";
export const COURSES_START = "<<<COURSES>>>";
export const COURSES_END = "<<<END_COURSES>>>";
export const CONSENT_START = "<<<CONSENT>>>";
export const CONSENT_END = "<<<END_CONSENT>>>";

/** Labels used when a reply asks for form consent in prose instead of a CONSENT block. */
export const CONSENT_YES = "Yes";
export const CONSENT_NO = "No";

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

const STRUCTURED_SUGGESTIONS =
  /<<<SUGGESTIONS>>>\s*([\s\S]*?)\s*<<<END_SUGGESTIONS>>>/i;
const STRUCTURED_CLARIFY =
  /<<<CLARIFY>>>\s*([\s\S]*?)\s*<<<END_CLARIFY>>>/i;
const STRUCTURED_PATH =
  /<<<PATH>>>\s*([\s\S]*?)\s*<<<END_PATH>>>/i;
const STRUCTURED_COURSES =
  /<<<COURSES>>>\s*([\s\S]*?)\s*<<<END_COURSES>>>/i;
const STRUCTURED_CONSENT =
  /<<<CONSENT>>>\s*([\s\S]*?)\s*<<<END_CONSENT>>>/i;
/**
 * Prose that is asking permission to open the contact form, or offering to
 * connect the visitor with Sales, without a CONSENT block.
 */
const FORM_CONSENT_ASK =
  /(?:would you like|do you want|are you (?:ok|okay)(?:\s+with|\s+to)?|is it (?:ok|okay)|shall i|can i|may i)[^?\n]{0,180}(?:fill(?:\s+\w+){0,3}\s+form|share your (?:contact )?details|be contacted|follow up with you|open (?:a |the )?(?:short )?(?:contact )?form|take your details)|(?:i can|i could|let me|happy to)\s+connect you with (?:our |the )?(?:team|sales)\b/i;
const LEGACY_HEADER =
  /(?:^|\n)\s*(?:You might also ask|Suggested follow-ups?|You could also ask)\s*:\s*\n?/i;
const LEGACY_ITEM = /^\s*(?:[-*•]|\d+[.)])?\s*[“"‘']?(.*?)[”"'']?\s*$/;
/** The clarify UI always adds a free-text "Something else…" control. */
const SOMETHING_ELSE_OPTION = /^something\s+else[\s.…]*$/i;

const MARKERS = [
  SUGGESTIONS_START,
  SUGGESTIONS_END,
  CLARIFY_START,
  CLARIFY_END,
  PATH_START,
  PATH_END,
  COURSES_START,
  COURSES_END,
  CONSENT_START,
  CONSENT_END,
];

function cleanItem(raw: string): string | null {
  const text = raw
    .trim()
    .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
    .replace(/^[“"‘']|[”"'']$/g, "")
    .trim();
  if (!text) return null;
  const upper = text.toUpperCase();
  if (MARKERS.some((m) => m.toUpperCase() === upper)) return null;
  return text;
}

function uniqueItems(items: string[], limit = 5): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.slice(0, limit);
}

function parseConsentBlock(block: string): ConsentPrompt | null {
  const lines = block
    .split("\n")
    .map(cleanItem)
    .filter((v): v is string => Boolean(v));
  if (lines.length < 3) return null;
  return { question: lines[0], yes: lines[1], no: lines[2] };
}

/** When the model asks in a sentence instead of a CONSENT block, still offer Yes / No. */
export function inferFormConsent(content: string): ConsentPrompt | null {
  if (!content || !FORM_CONSENT_ASK.test(content)) return null;
  return { question: "", yes: CONSENT_YES, no: CONSENT_NO };
}

function parseClarifyBlock(block: string): ClarifyPrompt | null {
  const lines = block
    .split("\n")
    .map(cleanItem)
    .filter((v): v is string => Boolean(v));
  if (lines.length < 2) return null;
  const [question, ...rest] = lines;
  const options = uniqueItems(
    rest.filter((option) => !SOMETHING_ELSE_OPTION.test(option.trim())),
    6,
  );
  if (!options.length) return null;
  return { question, options };
}

function parseStepFields(raw: string): PathStep | null {
  const parts = raw.split("|").map((p) => p.trim());
  if (!parts[0]) return null;
  const name = parts[0];
  const second = parts[1] || "";
  const isUrl = /^https?:\/\//i.test(second);
  if (isUrl) {
    return { name, url: second, blurb: parts.slice(2).join(" | ").trim() };
  }
  return { name, url: null, blurb: parts.slice(1).join(" | ").trim() };
}

function parsePathBlock(block: string): LearningPath | null {
  let title = "";
  let summary = "";
  const steps: PathStep[] = [];
  const alts: PathStep[] = [];

  for (const raw of block.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const lower = line.toLowerCase();
    if (lower.startsWith("title:")) title = line.slice(line.indexOf(":") + 1).trim();
    else if (lower.startsWith("summary:")) summary = line.slice(line.indexOf(":") + 1).trim();
    else if (lower.startsWith("step:")) {
      const step = parseStepFields(line.slice(line.indexOf(":") + 1).trim());
      if (step) steps.push(step);
    } else if (lower.startsWith("alt:")) {
      const alt = parseStepFields(line.slice(line.indexOf(":") + 1).trim());
      if (alt) alts.push(alt);
    }
  }

  if (!title || !steps.length) return null;
  return { title, summary, steps: steps.slice(0, 5), alts: alts.slice(0, 3) };
}

function parseCoursesBlock(block: string): CourseItem[] {
  const courses: CourseItem[] = [];
  for (const raw of block.split("\n")) {
    let line = raw.trim();
    if (!line) continue;
    if (line.toLowerCase().startsWith("course:")) {
      line = line.slice(line.indexOf(":") + 1).trim();
    }
    const step = parseStepFields(line);
    if (step) courses.push({ name: step.name, url: step.url, blurb: step.blurb });
  }
  return courses.slice(0, 8);
}

/** @deprecated Prefer splitReply */
export function splitSuggestions(text: string): { content: string; suggestions: string[] } {
  const parsed = splitReply(text);
  return { content: parsed.content, suggestions: parsed.suggestions };
}

const emptyReply = (): ParsedReply => ({
  content: "",
  suggestions: [],
  clarify: null,
  path: null,
  courses: [],
  consent: null,
});

export function splitReply(text: string): ParsedReply {
  if (!text) return emptyReply();

  let content = text;
  let suggestions: string[] = [];
  let clarify: ClarifyPrompt | null = null;
  let path: LearningPath | null = null;
  let courses: CourseItem[] = [];
  let consent: ConsentPrompt | null = null;

  const coursesMatch = content.match(STRUCTURED_COURSES);
  if (coursesMatch && coursesMatch.index != null) {
    courses = parseCoursesBlock(coursesMatch[1]);
    content = `${content.slice(0, coursesMatch.index)}${content.slice(
      coursesMatch.index + coursesMatch[0].length
    )}`.trimEnd();
  } else {
    const start = content.toUpperCase().indexOf(COURSES_START);
    if (start !== -1) {
      return { ...emptyReply(), content: content.slice(0, start).trimEnd() };
    }
  }

  const pathMatch = content.match(STRUCTURED_PATH);
  if (pathMatch && pathMatch.index != null) {
    path = parsePathBlock(pathMatch[1]);
    content = `${content.slice(0, pathMatch.index)}${content.slice(
      pathMatch.index + pathMatch[0].length
    )}`.trimEnd();
  } else {
    const start = content.toUpperCase().indexOf(PATH_START);
    if (start !== -1) {
      return { ...emptyReply(), content: content.slice(0, start).trimEnd(), courses };
    }
  }

  const clarifyMatch = content.match(STRUCTURED_CLARIFY);
  if (clarifyMatch && clarifyMatch.index != null) {
    clarify = parseClarifyBlock(clarifyMatch[1]);
    content = `${content.slice(0, clarifyMatch.index)}${content.slice(
      clarifyMatch.index + clarifyMatch[0].length
    )}`.trimEnd();
  } else {
    const start = content.toUpperCase().indexOf(CLARIFY_START);
    if (start !== -1) {
      return { ...emptyReply(), content: content.slice(0, start).trimEnd(), path, courses };
    }
  }

  const consentMatch = content.match(STRUCTURED_CONSENT);
  if (consentMatch && consentMatch.index != null) {
    consent = parseConsentBlock(consentMatch[1]);
    content = `${content.slice(0, consentMatch.index)}${content.slice(
      consentMatch.index + consentMatch[0].length
    )}`.trimEnd();
  } else {
    const start = content.toUpperCase().indexOf(CONSENT_START);
    if (start !== -1) {
      return { ...emptyReply(), content: content.slice(0, start).trimEnd(), clarify, path, courses };
    }
  }

  const suggestionsMatch = content.match(STRUCTURED_SUGGESTIONS);
  if (suggestionsMatch && suggestionsMatch.index != null) {
    suggestions = uniqueItems(
      suggestionsMatch[1]
        .split("\n")
        .map(cleanItem)
        .filter((v): v is string => Boolean(v))
    );
    content = `${content.slice(0, suggestionsMatch.index)}${content.slice(
      suggestionsMatch.index + suggestionsMatch[0].length
    )}`.trimEnd();
  } else {
    const start = content.toUpperCase().indexOf(SUGGESTIONS_START);
    if (start !== -1) {
      return { ...emptyReply(), content: content.slice(0, start).trimEnd(), clarify, path, courses, consent };
    }

    const legacy = LEGACY_HEADER.exec(content);
    if (legacy && legacy.index != null) {
      const head = content.slice(0, legacy.index).trimEnd();
      const tail = content.slice(legacy.index + legacy[0].length);
      const legacyItems: string[] = [];
      for (const line of tail.split("\n")) {
        if (!line.trim()) {
          if (legacyItems.length) break;
          continue;
        }
        const m = line.match(LEGACY_ITEM);
        const cleaned = cleanItem(m?.[1] ?? line);
        if (cleaned) legacyItems.push(cleaned);
      }
      content = head;
      suggestions = uniqueItems(legacyItems);
    }
  }

  const visible = content.trimEnd();
  if (!clarify && !consent) consent = inferFormConsent(visible);
  return { content: visible, suggestions, clarify, path, courses, consent };
}
