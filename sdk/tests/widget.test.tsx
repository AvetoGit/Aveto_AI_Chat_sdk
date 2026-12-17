import React, { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  destroy,
  destroyAll,
  getInstance,
  init,
  listInstances,
  open,
  close,
  toggle,
  updateConfig,
  ChatbotWidgetElement,
  CHATBOT_ELEMENT_TAG,
  defineChatbotElement,
  type ChatbotWidgetInstance,
} from "../src/widget";
import ChatbotWidgetReact, {
  type ChatbotWidgetReactHandle,
} from "../src/react";

async function flush(ms = 0) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value"
  )?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeAll(() => {
  defineChatbotElement();
});

describe("<ai-chatbot-widget> custom element", () => {
  it("renders inside Shadow DOM with injected isolated styles and parsed attributes", async () => {
    const el = document.createElement(CHATBOT_ELEMENT_TAG) as ChatbotWidgetElement;
    el.setAttribute("id", "element-a");
    el.setAttribute("title", "Acme Support");
    el.setAttribute("position", "top-left");
    el.setAttribute("theme-mode", "dark");
    el.setAttribute("width", "480");
    el.setAttribute("height", "600px");
    el.setAttribute("initial-open", "true");
    el.setAttribute("launcher-enabled", "false");
    el.setAttribute("features-sessions", "false");
    el.setAttribute("features-persistence", "false");
    el.setAttribute("features-voice-input", "false");
    el.setAttribute("features-emoji-picker", "false");
    el.setAttribute("features-sound", "false");
    el.setAttribute("analytics-enabled", "false");
    el.setAttribute("approved-link-domains", "example.org, docs.example.org");
    el.setAttribute("custom-css", ".custom-rule{color:red}");

    await act(async () => {
      document.body.appendChild(el);
    });
    await flush();

    const shadow = el.shadowRoot;
    expect(shadow).not.toBeNull();
    expect(shadow?.mode).toBe("open");

    const style = shadow?.querySelector("style[data-chatbot-widget-styles]");
    expect(style?.textContent).toContain(":host");
    expect(style?.textContent).toContain(".mento-container");
    expect(style?.textContent).toContain(".custom-rule{color:red}");

    expect(el.getAttribute("data-position")).toBe("top-left");
    expect(el.getAttribute("data-theme-mode")).toBe("dark");
    expect(el.style.getPropertyValue("--mento-widget-width")).toBe("480px");
    expect(el.style.getPropertyValue("--mento-widget-height")).toBe("600px");

    const config = el.getConfig();
    expect(config).toMatchObject({
      id: "element-a",
      title: "Acme Support",
      position: "top-left",
      approvedLinkDomains: ["example.org", "docs.example.org"],
      features: { sessions: false, persistence: false, voiceInput: false },
      analytics: { enabled: false },
    });
    expect(config?.theme.mode).toBe("dark");
    expect(config?.dimensions.width).toBe("480px");

    expect(el.querySelector(".mento-container")).toBeNull();
    expect(shadow?.querySelector(".mento-container")).not.toBeNull();
    expect(shadow?.textContent).toContain("Acme Support");

    await act(async () => {
      el.destroy();
    });
    expect(document.getElementById("element-a")).toBeNull();
    expect(el.isConnected).toBe(false);
  });

  it("supports JS config properties, updateConfig and attribute updates", async () => {
    const el = document.createElement(CHATBOT_ELEMENT_TAG) as ChatbotWidgetElement;
    el.config = {
      id: "element-b",
      title: "Properties",
      welcomeMessage: "Hi from JS",
      theme: { mode: "light", colors: { primary: "#0055ff" } },
      features: { sessions: false, persistence: false },
      analytics: { enabled: false },
      launcher: { enabled: false },
      initialOpen: true,
    };
    await act(async () => {
      document.body.appendChild(el);
    });
    await flush();

    expect(el.getConfig()?.title).toBe("Properties");
    expect(el.getConfig()?.welcomeMessage).toBe("Hi from JS");
    expect(el.style.getPropertyValue("--mento-primary")).toBe("#0055ff");
    expect(el.shadowRoot?.textContent).toContain("Hi from JS");

    await act(async () => {
      el.updateConfig({
        title: "Updated",
        position: "bottom-left",
        theme: { mode: "dark", colors: { primaryHover: "#0033aa" } },
        dimensions: { width: 520 },
        customCss: ".updated{}",
      });
    });
    await flush();
    expect(el.getConfig()?.title).toBe("Updated");
    expect(el.getConfig()?.position).toBe("bottom-left");
    expect(el.getAttribute("data-position")).toBe("bottom-left");
    expect(el.getAttribute("data-theme-mode")).toBe("dark");
    expect(el.style.getPropertyValue("--mento-primary")).toBe("#0055ff");
    expect(el.style.getPropertyValue("--mento-primary-hover")).toBe("#0033aa");
    expect(el.style.getPropertyValue("--mento-widget-width")).toBe("520px");
    expect(el.shadowRoot?.querySelector("style")?.textContent).toContain(".updated{}");

    await act(async () => {
      el.setAttribute("placeholder", "Updated placeholder");
    });
    await flush();
    expect(el.getConfig()?.placeholder).toBe("Updated placeholder");

    await act(async () => {
      el.remove();
    });
    expect(el.isOpen()).toBe(false);
  });

  it("handles auto theme mode with matchMedia and cleans up on destroy", async () => {
    const listeners: Array<() => void> = [];
    let dark = false;
    const removeListener = vi.fn();
    const matchMedia = vi.fn(() => ({
      get matches() {
        return dark;
      },
      media: "(prefers-color-scheme: dark)",
      onchange: null,
      addEventListener: (_: string, callback: () => void) => listeners.push(callback),
      removeEventListener: removeListener,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    const original = window.matchMedia;
    Object.defineProperty(window, "matchMedia", { value: matchMedia, configurable: true });

    const el = document.createElement(CHATBOT_ELEMENT_TAG) as ChatbotWidgetElement;
    el.config = {
      id: "auto-theme",
      theme: { mode: "auto" },
      launcher: { enabled: false },
      features: { sessions: false, persistence: false },
      analytics: { enabled: false },
    };
    await act(async () => {
      document.body.appendChild(el);
    });
    expect(el.getAttribute("data-theme-mode")).toBe("light");
    expect(listeners).toHaveLength(1);

    dark = true;
    listeners[0]();
    expect(el.getAttribute("data-theme-mode")).toBe("dark");

    await act(async () => {
      el.destroy();
    });
    expect(removeListener).toHaveBeenCalledTimes(1);
    Object.defineProperty(window, "matchMedia", { value: original, configurable: true });
  });
});

describe("script API lifecycle, events and multiple instances", () => {
  it("initializes into a container and exposes lifecycle methods and events", async () => {
    const container = document.createElement("div");
    container.id = "chat-container";
    document.body.appendChild(container);

    const onOpen = vi.fn();
    const onClose = vi.fn();
    const domOpen = vi.fn();
    const domClose = vi.fn();
    container.addEventListener("chatbot:open", domOpen);
    container.addEventListener("chatbot:close", domClose);

    let instance: ChatbotWidgetInstance | null = null;
    await act(async () => {
      instance = init({
        container: "#chat-container",
        config: {
          id: "instance-a",
          launcher: { enabled: false },
          position: "bottom-right",
          theme: { mode: "light", colors: { primary: "#111111" } },
          features: { sessions: false, persistence: false, sound: false },
          analytics: { enabled: false },
          events: { onOpen, onClose },
        },
      });
    });
    await flush();

    expect(instance).not.toBeNull();
    const widget = instance as unknown as ChatbotWidgetInstance;
    expect(widget.id).toBe("instance-a");
    expect(container.children).toHaveLength(1);
    expect(widget.element).toBeInstanceOf(ChatbotWidgetElement);
    expect(widget.isOpen()).toBe(false);

    await act(async () => {
      widget.open();
    });
    await flush();
    expect(widget.isOpen()).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0][0]).toMatchObject({ instanceId: "instance-a" });
    expect(domOpen).toHaveBeenCalledTimes(1);
    const openEvent = domOpen.mock.calls[0][0] as CustomEvent;
    expect(openEvent.bubbles).toBe(true);
    expect(openEvent.composed).toBe(true);
    expect(openEvent.detail).toMatchObject({ instanceId: "instance-a" });

    await act(async () => {
      widget.toggle();
    });
    expect(widget.isOpen()).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(domClose).toHaveBeenCalledTimes(1);
    expect(domClose.mock.calls[0][0].detail).toMatchObject({ instanceId: "instance-a" });

    // Calling close again when already closed is a no-op.
    widget.close();
    expect(onClose).toHaveBeenCalledTimes(1);

    await act(async () => {
      widget.updateConfig({
        position: "top-right",
        theme: { colors: { primary: "#222222" } },
      });
    });
    expect(widget.getConfig().position).toBe("top-right");
    expect(widget.element.getAttribute("data-position")).toBe("top-right");
    expect(widget.element.style.getPropertyValue("--mento-primary")).toBe("#222222");

    await act(async () => {
      widget.destroy();
    });
    expect(container.children).toHaveLength(0);
    expect(getInstance("instance-a")).toBeUndefined();
  });

  it("isolates multiple instances and module-level helpers by id", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);

    let first!: ChatbotWidgetInstance;
    let second!: ChatbotWidgetInstance;
    await act(async () => {
      first = init({
        container,
        config: {
          id: "multi-a",
          storage: { namespace: "tenant-a" },
          launcher: { enabled: false },
          features: { sessions: false, persistence: false },
          analytics: { enabled: false },
        },
      });
      second = init({
        container,
        config: {
          id: "multi-b",
          storage: { namespace: "tenant-b" },
          initialOpen: true,
          launcher: { enabled: false },
          features: { sessions: false, persistence: false },
          analytics: { enabled: false },
        },
      });
    });
    await flush();

    expect(listInstances()).toEqual(["multi-a", "multi-b"]);
    expect(first.isOpen()).toBe(false);
    expect(second.isOpen()).toBe(true);
    expect(first.element.shadowRoot).not.toBe(second.element.shadowRoot);
    expect(first.getConfig().storage.namespace).toBe("tenant-a");
    expect(second.getConfig().storage.namespace).toBe("tenant-b");
    expect(first.element.getAttribute("id")).toBe("multi-a");

    await act(async () => {
      open("multi-a");
    });
    expect(first.isOpen()).toBe(true);
    expect(second.isOpen()).toBe(true);

    await act(async () => {
      close("multi-b");
    });
    expect(second.isOpen()).toBe(false);

    await act(async () => {
      toggle("multi-b");
    });
    expect(second.isOpen()).toBe(true);

    await act(async () => {
      updateConfig("multi-a", { title: "Tenant A Helper" });
    });
    expect(first.getConfig().title).toBe("Tenant A Helper");
    expect(second.getConfig().title).not.toBe("Tenant A Helper");

    await act(async () => {
      destroy("multi-a");
    });
    expect(getInstance("multi-a")).toBeUndefined();
    expect(getInstance("multi-b")).toBe(second);
    expect(container.children).toHaveLength(1);

    await act(async () => {
      destroyAll();
    });
    expect(listInstances()).toEqual([]);
    expect(container.children).toHaveLength(0);

    expect(() => init({ container: "#does-not-exist" })).toThrow(/was not found/);
  });

  it("streams a custom onMessage reply through the rendered widget", async () => {
    const onMessage = vi.fn(async ({ message }: { message: string }) => `Echo: ${message}`);
    const onMessageSent = vi.fn();
    const onMessageReceived = vi.fn();
    const onOpen = vi.fn();

    const container = document.createElement("div");
    document.body.appendChild(container);
    let instance!: ChatbotWidgetInstance;
    await act(async () => {
      instance = init({
        container,
        config: {
          id: "chat-flow",
          onMessage,
          initialOpen: true,
          launcher: { enabled: false },
          features: {
            sound: false,
            voiceInput: false,
            emojiPicker: false,
            feedback: false,
            leadCapture: false,
            persistence: false,
            downloadTranscript: false,
            newChat: false,
            minimize: false,
          },
          analytics: { enabled: false },
          events: { onOpen, onMessageSent, onMessageReceived },
        },
      });
    });
    await flush(10);

    const shadow = instance.element.shadowRoot!;
    const textarea = shadow.querySelector("textarea.mento-input") as HTMLTextAreaElement;
    expect(textarea).toBeTruthy();

    await act(async () => {
      setTextareaValue(textarea, "Hi there");
    });
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });

    for (let attempt = 0; attempt < 10 && onMessageReceived.mock.calls.length === 0; attempt += 1) {
      await flush(10);
    }

    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(onMessage.mock.calls[0][0]).toMatchObject({ message: "Hi there" });
    expect(onMessageSent).toHaveBeenCalledTimes(1);
    expect(onMessageSent.mock.calls[0][0]).toMatchObject({
      instanceId: "chat-flow",
      via: "input",
      message: { role: "user", content: "Hi there" },
    });
    expect(onMessageReceived).toHaveBeenCalledTimes(1);
    expect(onMessageReceived.mock.calls[0][0]).toMatchObject({
      instanceId: "chat-flow",
      message: { role: "assistant", content: "Echo: Hi there" },
    });
    expect(shadow.textContent).toContain("Echo: Hi there");
    expect(localStorage.getItem("chat_messages")).toBeNull();

    await act(async () => {
      instance.destroy();
    });
  });
});

describe("optional React wrapper", () => {
  it("renders the same custom element and exposes the lifecycle handle", async () => {
    const onOpen = vi.fn();
    const ref = createRef<ChatbotWidgetReactHandle>();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);

    await act(async () => {
      root.render(
        <ChatbotWidgetReact
          ref={ref}
          config={{
            id: "react-widget",
            launcher: { enabled: false },
            features: { sessions: false, persistence: false, sound: false },
            analytics: { enabled: false },
          }}
          onOpen={onOpen}
        />
      );
    });
    await flush();

    const element = host.querySelector(CHATBOT_ELEMENT_TAG) as ChatbotWidgetElement;
    expect(element).toBeTruthy();
    expect(element).toBeInstanceOf(ChatbotWidgetElement);
    expect(element.getConfig()?.id).toBe("react-widget");
    expect(ref.current?.getConfig()?.id).toBe("react-widget");
    expect(ref.current?.isOpen()).toBe(false);

    await act(async () => {
      ref.current?.open();
    });
    await flush();
    expect(ref.current?.isOpen()).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0][0]).toMatchObject({ instanceId: "react-widget" });

    await act(async () => {
      ref.current?.updateConfig({ position: "top-right" });
    });
    expect(element.getAttribute("data-position")).toBe("top-right");

    await act(async () => {
      ref.current?.close();
      root.unmount();
    });
    expect(host.children).toHaveLength(0);
  });
});
