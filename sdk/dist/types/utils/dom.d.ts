/** Return the composed event path, falling back to the event target. */
export declare function eventPath(event: Event): EventTarget[];
/** True when any element in the event's composed path matches the selector. */
export declare function eventPathMatches(event: Event, selector: string): boolean;
/** True when any element in the event's composed path is `container` or inside it. */
export declare function eventPathIncludes(event: Event, container: Node | null): boolean;
