import { afterEach } from "vitest";

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const local = new MemoryStorage();
const session = new MemoryStorage();
for (const target of [globalThis, typeof window !== "undefined" ? window : null]) {
  if (!target) continue;
  try {
    Object.defineProperty(target, "localStorage", {
      value: local,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(target, "sessionStorage", {
      value: session,
      configurable: true,
      writable: true,
    });
  } catch {
    /* fall back to the environment's storage */
  }
}

if (typeof HTMLElement !== "undefined" && typeof HTMLElement.prototype.scrollTo !== "function") {
  HTMLElement.prototype.scrollTo = function scrollTo() {};
}

if (typeof window !== "undefined" && typeof window.requestAnimationFrame !== "function") {
  window.requestAnimationFrame = (callback: FrameRequestCallback) =>
    setTimeout(() => callback(Date.now()), 0) as unknown as number;
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  if (typeof document !== "undefined") document.body.innerHTML = "";
  local.clear();
  session.clear();
});
