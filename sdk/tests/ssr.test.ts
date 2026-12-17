// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ChatbotWidgetElement, getInstance, init, listInstances } from "../src/index";
import ChatbotWidgetReact from "../src/react";

describe("SSR safety", () => {
  it("imports server-side without browser globals", () => {
    expect(typeof ChatbotWidgetElement).toBe("function");
    expect(typeof ChatbotWidgetReact).toBe("object");
    expect(getInstance()).toBeUndefined();
    expect(listInstances()).toEqual([]);
  });

  it("rejects init() outside a browser", () => {
    expect(() => init()).toThrow(/browser/i);
  });
});
