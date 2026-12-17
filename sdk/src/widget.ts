import type { ChatbotWidgetConfig, ResolvedChatbotConfig } from "./config/types";
import { ChatbotWidgetElement, CHATBOT_ELEMENT_TAG } from "./element/ChatbotWidgetElement";

export { ChatbotWidgetElement, CHATBOT_ELEMENT_TAG };

/** Register the `<ai-chatbot-widget>` custom element (idempotent, browser-only). */
export function defineChatbotElement(tagName = CHATBOT_ELEMENT_TAG): void {
  if (typeof customElements === "undefined" || typeof customElements.get !== "function") return;
  if (customElements.get(tagName)) return;
  try {
    customElements.define(tagName, ChatbotWidgetElement);
  } catch (error) {
    // Another bundle may have registered the element concurrently.
    if (!customElements.get(tagName)) {
      console.error("[ChatbotWidget] Failed to register custom element:", error);
    }
  }
}

export interface InitWidgetOptions {
  /** Element or CSS selector to append the widget host into. Defaults to `document.body`. */
  container?: Element | string | null;
  config?: ChatbotWidgetConfig;
}

export interface ChatbotWidgetInstance {
  readonly id: string;
  readonly element: ChatbotWidgetElement;
  open(): void;
  close(): void;
  toggle(): void;
  updateConfig(patch: ChatbotWidgetConfig): void;
  destroy(): void;
  getConfig(): ResolvedChatbotConfig;
  isOpen(): boolean;
}

const instances = new Map<string, ChatbotWidgetInstance>();
let fallbackIdCounter = 0;

function resolveContainer(container?: Element | string | null): Element {
  if (typeof document === "undefined") {
    throw new Error("ChatbotWidget.init() can only be called in a browser.");
  }
  if (!container) return document.body;
  if (typeof container === "string") {
    const found = document.querySelector(container);
    if (!found) throw new Error(`ChatbotWidget.init(): container "${container}" was not found.`);
    return found;
  }
  return container;
}

function nextId(): string {
  let id = "";
  do {
    fallbackIdCounter += 1;
    id = `chatbot-${fallbackIdCounter}`;
  } while (instances.has(id) || document.getElementById(id));
  return id;
}

/** Create and mount a widget instance into `options.container`. */
export function init(options: InitWidgetOptions = {}): ChatbotWidgetInstance {
  if (typeof document === "undefined") {
    throw new Error("ChatbotWidget.init() can only be called in a browser.");
  }
  defineChatbotElement();
  if (typeof customElements === "undefined" || !customElements.get(CHATBOT_ELEMENT_TAG)) {
    throw new Error("ChatbotWidget: custom elements are not supported in this browser.");
  }

  const parent = resolveContainer(options.container);
  const config = options.config ?? {};
  const id = config.id || nextId();

  const element = document.createElement(CHATBOT_ELEMENT_TAG) as ChatbotWidgetElement;
  element.setAttribute("id", id);
  element.config = config;
  parent.appendChild(element);

  const instance: ChatbotWidgetInstance = {
    id,
    element,
    open: () => element.open(),
    close: () => element.close(),
    toggle: () => element.toggle(),
    updateConfig: (patch) => element.updateConfig(patch),
    destroy: () => {
      instances.delete(instance.id);
      element.destroy();
    },
    getConfig: () => element.getConfig() as ResolvedChatbotConfig,
    isOpen: () => element.isOpen(),
  };
  instances.set(id, instance);
  return instance;
}

function resolveInstance(id?: string): ChatbotWidgetInstance | undefined {
  if (id) return instances.get(id);
  const all = Array.from(instances.values());
  return all[all.length - 1];
}

export function getInstance(id?: string): ChatbotWidgetInstance | undefined {
  return resolveInstance(id);
}

export function listInstances(): string[] {
  return Array.from(instances.keys());
}

export function open(id?: string): void {
  resolveInstance(id)?.open();
}

export function close(id?: string): void {
  resolveInstance(id)?.close();
}

export function toggle(id?: string): void {
  resolveInstance(id)?.toggle();
}

/**
 * Update a widget's config.
 * - `updateConfig(patch)` updates the most recently created instance.
 * - `updateConfig(id, patch)` updates a specific instance by id.
 */
export function updateConfig(idOrPatch: string | ChatbotWidgetConfig, patch?: ChatbotWidgetConfig): void {
  if (typeof idOrPatch === "string") {
    instances.get(idOrPatch)?.updateConfig(patch ?? {});
    return;
  }
  resolveInstance()?.updateConfig(idOrPatch);
}

export function destroy(id?: string): void {
  if (id) {
    const instance = instances.get(id);
    instances.delete(id);
    instance?.destroy();
    return;
  }
  const instance = resolveInstance();
  if (instance) {
    instances.delete(instance.id);
    instance.destroy();
  }
}

export function destroyAll(): void {
  for (const instance of Array.from(instances.values())) {
    instances.delete(instance.id);
    instance.destroy();
  }
}
