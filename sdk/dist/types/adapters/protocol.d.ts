import type { NormalizedStreamEvent, StreamHandlers } from "./types";
/**
 * Convert a raw JSON event from the built-in SSE protocol into a normalized
 * widget event. Returns `null` for unknown or malformed events.
 */
export declare function normalizeStreamEvent(raw: unknown): NormalizedStreamEvent | null;
/** Default parser for one SSE `data:` payload (JSON encoded event). */
export declare function parseDefaultSseEvent(data: string): NormalizedStreamEvent | null;
export interface EventDispatchState {
    answer: string;
    finished: boolean;
}
/** Apply one normalized event to the stream handlers. Throws on `error` events. */
export declare function dispatchStreamEvent(event: NormalizedStreamEvent, handlers: StreamHandlers, state: EventDispatchState): void;
