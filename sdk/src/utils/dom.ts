/** Return the composed event path, falling back to the event target. */
export function eventPath(event: Event): EventTarget[] {
  const path = (event as Event & { composedPath?: () => EventTarget[] }).composedPath?.();
  if (path && path.length) return path;
  return event.target ? [event.target] : [];
}

/** True when any element in the event's composed path matches the selector. */
export function eventPathMatches(event: Event, selector: string): boolean {
  return eventPath(event).some(
    (node) =>
      typeof (node as Element).matches === "function" && (node as Element).matches(selector)
  );
}

/** True when any element in the event's composed path is `container` or inside it. */
export function eventPathIncludes(event: Event, container: Node | null): boolean {
  if (!container) return false;
  return eventPath(event).some((node) => node === container || (node instanceof Node && container.contains(node)));
}
