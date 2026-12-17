import { describe, expect, it, vi } from "vitest";
import {
  cleanParams,
  trackEvent,
  trackLinkClick,
} from "../src/services/analytics";
import {
  clearMessages,
  loadMessages,
  messagesStorageKey,
  saveMessages,
} from "../src/hooks/useChatPersistence";
import { createMessage } from "../src/services/chatbot.service";
import {
  chatMetadata,
  conversationStorageKey,
  storedConversationId,
} from "../src/services/chatSession";
import type { AnalyticsEventPayload, LinkClickPayload } from "../src/adapters/types";

describe("analytics tracking", () => {
  it("cleans parameters and reports events to callbacks and adapters", () => {
    const trackEventAdapter = vi.fn();
    const onEvent = vi.fn();
    const events: AnalyticsEventPayload[] = [];
    trackEventAdapter.mockImplementation((event: AnalyticsEventPayload) => events.push(event));

    trackEvent(
      {
        adapter: { trackEvent: trackEventAdapter },
        onEvent,
        namespace: "tenant-a",
        conversationId: () => "conv-1",
      },
      "chat_message_sent",
      { via: "input", count: 2, flag: true, long: "x".repeat(300), bad: { nested: true } as never }
    );

    expect(cleanParams({ long: "x".repeat(300), bad: { a: 1 } as never })).toEqual({
      long: "x".repeat(200),
    });
    expect(onEvent).toHaveBeenCalledWith("chat_message_sent", {
      via: "input",
      count: 2,
      flag: true,
      long: "x".repeat(200),
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      event_name: "chat_message_sent",
      params: { via: "input", count: 2, flag: true, long: "x".repeat(200) },
      conversation_id: "conv-1",
      page_url: window.location.href,
    });
    expect(events[0].visitor_id).toBeTruthy();
    expect(localStorage.getItem("mc_visitor_id:tenant-a")).toBe(events[0].visitor_id);
  });

  it("respects the enabled flag and isolates callback errors from the adapter", () => {
    const adapter = { trackEvent: vi.fn() };
    trackEvent({ enabled: false, adapter }, "ignored");
    expect(adapter.trackEvent).not.toHaveBeenCalled();

    trackEvent(
      {
        adapter,
        onEvent: () => {
          throw new Error("callback failure");
        },
      },
      "still_tracked"
    );
    expect(adapter.trackEvent).toHaveBeenCalledTimes(1);
  });

  it("tracks link clicks only when a conversation id is available", async () => {
    const trackLinkClickAdapter = vi.fn<(payload: LinkClickPayload) => void>();
    const tracker = {
      adapter: { trackLinkClick: trackLinkClickAdapter },
      conversationId: () => "conv-1" as string | null,
    };
    trackLinkClick(tracker, {
      url: "https://www.managementconcepts.com/course/1",
      source: "course",
      label: "Course 1",
    });
    const payload = trackLinkClickAdapter.mock.calls[0][0];
    expect(payload).toMatchObject({
      conversation_id: "conv-1",
      url: "https://www.managementconcepts.com/course/1",
      source: "course",
      label: "Course 1",
      page_path: `${window.location.pathname}${window.location.search}`,
    });

    trackLinkClick({ ...tracker, conversationId: () => null }, {
      url: "https://www.managementconcepts.com/course/1",
      source: "answer",
    });
    expect(trackLinkClickAdapter).toHaveBeenCalledTimes(1);
  });
});

describe("message persistence", () => {
  it("uses legacy keys for the default namespace and namespaced keys otherwise", () => {
    expect(messagesStorageKey()).toBe("chat_messages");
    expect(messagesStorageKey("default")).toBe("chat_messages");
    expect(messagesStorageKey("tenant-a")).toBe("chat_messages:tenant-a");

    const messages = [createMessage("user", "Hello"), createMessage("assistant", "Hi there")];
    saveMessages(messages);
    expect(localStorage.getItem("chat_messages")).toBeTruthy();
    const loaded = loadMessages();
    expect(loaded?.map((message) => message.content)).toEqual(["Hello", "Hi there"]);
    expect(loaded?.[0].timestamp).toBeInstanceOf(Date);

    saveMessages([createMessage("user", "Tenant message")], "tenant-a");
    expect(localStorage.getItem("chat_messages:tenant-a")).toBeTruthy();
    expect(loadMessages("tenant-a")?.map((m) => m.content)).toEqual(["Tenant message"]);
    expect(loadMessages()?.map((m) => m.content)).toEqual(["Hello", "Hi there"]);

    clearMessages("tenant-a");
    expect(loadMessages("tenant-a")).toBeNull();
    expect(loadMessages()).toHaveLength(2);
  });

  it("returns null for corrupt or missing storage", () => {
    expect(loadMessages("missing")).toBeNull();
    localStorage.setItem("chat_messages", "{not json");
    expect(loadMessages()).toBeNull();
  });

  it("keeps conversation ids in sessionStorage with namespace support", () => {
    expect(conversationStorageKey()).toBe("mc_conversation_id");
    expect(conversationStorageKey("tenant-a")).toBe("mc_conversation_id:tenant-a");
    expect(storedConversationId()).toBeNull();
    sessionStorage.setItem("mc_conversation_id", "conv-default");
    sessionStorage.setItem("mc_conversation_id:tenant-a", "conv-a");
    expect(storedConversationId()).toBe("conv-default");
    expect(storedConversationId("tenant-a")).toBe("conv-a");
  });

  it("captures first-touch metadata from the browser location", () => {
    window.history.replaceState({}, "", "/resources?utm_source=search&utm_medium=cpc&utm_campaign=q4");
    const metadata = chatMetadata();
    expect(metadata).toMatchObject({
      page_url: window.location.href,
      site: window.location.hostname,
      utm_source: "search",
      utm_medium: "cpc",
      utm_campaign: "q4",
    });
    expect(metadata?.utm_term).toBeUndefined();
  });
});
