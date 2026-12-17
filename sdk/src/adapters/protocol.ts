import type { ConsentPrompt, ClarifyPrompt, CourseItem, LearningPath, PathStep } from "../services/parseSuggestions";
import type { NormalizedStreamEvent, StreamHandlers } from "./types";

function asPathSteps(value: unknown): PathStep[] {
  if (!Array.isArray(value)) return [];
  const steps: PathStep[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.name !== "string" || !row.name.trim()) continue;
    steps.push({
      name: row.name.trim(),
      url: typeof row.url === "string" ? row.url : null,
      blurb: typeof row.blurb === "string" ? row.blurb : "",
    });
  }
  return steps;
}

function asCourses(value: unknown): CourseItem[] {
  return asPathSteps(value).map((step) => ({
    name: step.name,
    url: step.url,
    blurb: step.blurb,
  }));
}

/**
 * Convert a raw JSON event from the built-in SSE protocol into a normalized
 * widget event. Returns `null` for unknown or malformed events.
 */
export function normalizeStreamEvent(raw: unknown): NormalizedStreamEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const event = raw as Record<string, unknown>;
  const type = event.type;
  if (typeof type !== "string") return null;

  switch (type) {
    case "status":
      return typeof event.text === "string" && event.text ? { type: "status", text: event.text } : null;
    case "token":
      return typeof event.text === "string" && event.text ? { type: "token", text: event.text } : null;
    case "suggestions": {
      if (!Array.isArray(event.items)) return null;
      const items = event.items.filter(
        (item): item is string => typeof item === "string" && Boolean(item.trim())
      );
      return items.length ? { type: "suggestions", items } : null;
    }
    case "clarify": {
      if (
        typeof event.question !== "string" ||
        !event.question.trim() ||
        !Array.isArray(event.options) ||
        !event.options.length
      ) {
        return null;
      }
      const options = event.options.filter(
        (item): item is string => typeof item === "string" && Boolean(item.trim())
      );
      if (!options.length) return null;
      return {
        type: "clarify",
        question: event.question.trim(),
        options,
        ...(event.binary === true ? { binary: true } : {}),
      };
    }
    case "consent": {
      if (
        typeof event.question !== "string" ||
        !event.question.trim() ||
        typeof event.yes !== "string" ||
        !event.yes.trim() ||
        typeof event.no !== "string" ||
        !event.no.trim()
      ) {
        return null;
      }
      return {
        type: "consent",
        question: event.question.trim(),
        yes: event.yes.trim(),
        no: event.no.trim(),
      };
    }
    case "path": {
      const steps = asPathSteps(event.steps);
      if (typeof event.title !== "string" || !event.title.trim() || !steps.length) return null;
      return {
        type: "path",
        title: event.title.trim(),
        summary: typeof event.summary === "string" ? event.summary : "",
        steps,
        alts: asPathSteps(event.alts),
      };
    }
    case "courses": {
      const courses = asCourses(event.items);
      return courses.length ? { type: "courses", items: courses } : null;
    }
    case "done":
      return { type: "done" };
    case "show_lead_form":
      return { type: "show_lead_form" };
    case "error":
      return {
        type: "error",
        message: typeof event.message === "string" ? event.message : typeof event.text === "string" ? event.text : undefined,
      };
    default:
      return null;
  }
}

/** Default parser for one SSE `data:` payload (JSON encoded event). */
export function parseDefaultSseEvent(data: string): NormalizedStreamEvent | null {
  try {
    return normalizeStreamEvent(JSON.parse(data));
  } catch {
    return null;
  }
}

export interface EventDispatchState {
  answer: string;
  finished: boolean;
}

/** Apply one normalized event to the stream handlers. Throws on `error` events. */
export function dispatchStreamEvent(
  event: NormalizedStreamEvent,
  handlers: StreamHandlers,
  state: EventDispatchState
): void {
  switch (event.type) {
    case "status":
      handlers.onStatus?.(event.text);
      break;
    case "token":
      state.answer += event.text;
      handlers.onToken(event.text);
      break;
    case "suggestions":
      handlers.onSuggestions?.(event.items);
      break;
    case "clarify": {
      const clarify: ClarifyPrompt = {
        question: event.question,
        options: event.options,
        ...(event.binary ? { binary: true } : {}),
      };
      handlers.onClarify?.(clarify);
      break;
    }
    case "consent": {
      const consent: ConsentPrompt = {
        question: event.question,
        yes: event.yes,
        no: event.no,
      };
      handlers.onConsent?.(consent);
      break;
    }
    case "path": {
      const path: LearningPath = {
        title: event.title,
        summary: event.summary ?? "",
        steps: event.steps,
        alts: event.alts,
      };
      handlers.onPath?.(path);
      break;
    }
    case "courses":
      handlers.onCourses?.(event.items);
      break;
    case "done":
      state.finished = true;
      break;
    case "show_lead_form":
      handlers.onShowLeadForm?.();
      break;
    case "error":
      throw new Error(event.message || "Chat stream error");
  }
}
