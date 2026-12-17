import { describe, expect, it, vi } from "vitest";
import {
  APPROVED_BASE_DOMAIN,
  courseLabelFor,
  isApprovedHttpsUrl,
  isApprovedLinkHref,
  isCourseUrl,
  isSafeMailto,
} from "../src/services/approvedLinks";
import { splitReply, inferFormConsent } from "../src/services/parseSuggestions";

describe("approved links", () => {
  it("allows https URLs on the base domain and subdomains", () => {
    expect(APPROVED_BASE_DOMAIN).toBe("managementconcepts.com");
    for (const url of [
      "https://managementconcepts.com",
      "https://www.managementconcepts.com/course/leadership",
      "https://ecomm.managementconcepts.com/5113.pdf",
      "https://WWW.MANAGEMENTCONCEPTS.COM/Course/A%2B?name=value",
    ]) {
      expect(isApprovedHttpsUrl(url), url).toBe(true);
      expect(isApprovedLinkHref(url), url).toBe(true);
    }
  });

  it("rejects unsafe schemes, userinfo, ports and lookalike domains", () => {
    for (const url of [
      "",
      "http://www.managementconcepts.com/course/1",
      "//www.managementconcepts.com/course/1",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "https://evil-managementconcepts.com/course/1",
      "https://managementconcepts.com.evil.io/course/1",
      "https://www.managementconcepts.com:8443/course/1",
      "https://user:pass@www.managementconcepts.com/course/1",
      "https://www.managementconcepts.com./course/1",
      " https://www.managementconcepts.com/course/1",
    ]) {
      expect(isApprovedHttpsUrl(url), url).toBe(false);
      expect(isApprovedLinkHref(url), url).toBe(false);
    }
  });

  it("supports a configurable domain allowlist", () => {
    expect(isApprovedHttpsUrl("https://docs.example.org/a", ["example.org"])).toBe(true);
    expect(isApprovedHttpsUrl("https://www.example.org/a", ["example.org"])).toBe(true);
    expect(isApprovedHttpsUrl("https://managementconcepts.com/a", ["example.org"])).toBe(false);
    expect(isApprovedHttpsUrl("https://notexample.org/a", ["example.org"])).toBe(false);
  });

  it("accepts only plain mailto addresses", () => {
    expect(isSafeMailto("mailto:sales@managementconcepts.com")).toBe(true);
    expect(isSafeMailto("mailto:sales@managementconcepts.com?body=hi")).toBe(false);
    expect(isSafeMailto("mailto:sales@managementconcepts.com#x")).toBe(false);
    expect(isSafeMailto("mailto:not-an-email")).toBe(false);
    expect(isSafeMailto("mailto:a@b")).toBe(false);
    expect(isApprovedLinkHref("mailto:sales@managementconcepts.com")).toBe(true);
  });

  it("identifies course and certificate URLs and labels", () => {
    expect(isCourseUrl("https://www.managementconcepts.com/course/leadership")).toBe(true);
    expect(isCourseUrl("https://www.managementconcepts.com/product/5113")).toBe(true);
    expect(isCourseUrl("https://www.managementconcepts.com/certificate-program/x")).toBe(true);
    expect(isCourseUrl("https://www.managementconcepts.com/about")).toBe(false);
    expect(isCourseUrl("https://evil.com/course/1")).toBe(false);
    expect(courseLabelFor("https://www.managementconcepts.com/certificate-program/x")).toBe("Program");
    expect(courseLabelFor("https://www.managementconcepts.com/course/x")).toBe("Course");
    expect(courseLabelFor("https://www.managementconcepts.com/product/x")).toBe("Course");
    expect(courseLabelFor("https://www.managementconcepts.com/other")).toBe("Link");
  });
});

describe("reply parsing", () => {
  it("parses all structured blocks out of assistant prose", () => {
    const raw = [
      "Here are suggestions for you.",
      "<<<SUGGESTIONS>>>",
      "- Course A",
      "- Course B",
      "- course a",
      "<<<END_SUGGESTIONS>>>",
      "<<<COURSES>>>",
      "course: Leadership 101 | https://www.managementconcepts.com/course/1 | Great start",
      "Excel Basics | https://www.managementconcepts.com/product/2",
      "<<<END_COURSES>>>",
      "<<<PATH>>>",
      "title: Data Track",
      "summary: Start here",
      "step: Intro | https://www.managementconcepts.com/course/1 | First step",
      "alt: Alternative | https://www.managementconcepts.com/course/2",
      "<<<END_PATH>>>",
      "<<<CLARIFY>>>",
      "What is your role?",
      "Analyst",
      "Manager",
      "Something else…",
      "<<<END_CLARIFY>>>",
      "<<<CONSENT>>>",
      "May we contact you?",
      "Yes, share my details",
      "No thanks",
      "<<<END_CONSENT>>>",
    ].join("\n");

    const parsed = splitReply(raw);
    expect(parsed.content).toBe("Here are suggestions for you.");
    expect(parsed.suggestions).toEqual(["Course A", "Course B"]);
    expect(parsed.courses).toEqual([
      { name: "Leadership 101", url: "https://www.managementconcepts.com/course/1", blurb: "Great start" },
      { name: "Excel Basics", url: "https://www.managementconcepts.com/product/2", blurb: "" },
    ]);
    expect(parsed.path).toEqual({
      title: "Data Track",
      summary: "Start here",
      steps: [{ name: "Intro", url: "https://www.managementconcepts.com/course/1", blurb: "First step" }],
      alts: [{ name: "Alternative", url: "https://www.managementconcepts.com/course/2", blurb: "" }],
    });
    expect(parsed.clarify).toEqual({
      question: "What is your role?",
      options: ["Analyst", "Manager"],
    });
    expect(parsed.consent).toEqual({
      question: "May we contact you?",
      yes: "Yes, share my details",
      no: "No thanks",
    });
  });

  it("drops dangling structured blocks when a closing marker is missing", () => {
    const parsed = splitReply("Visible text\n<<<PATH>>>\ntitle: Cut off");
    expect(parsed.content).toBe("Visible text");
    expect(parsed.path).toBeNull();
  });

  it("supports legacy heading-based suggestion lists", () => {
    const parsed = splitReply("Answer text\n\nYou might also ask:\n- One\n- Two\n- One");
    expect(parsed.content).toBe("Answer text");
    expect(parsed.suggestions).toEqual(["One", "Two"]);
  });

  it("infers a Yes/No consent prompt from prose questions", () => {
    expect(inferFormConsent("Would you like to share your contact details?")).not.toBeNull();
    expect(inferFormConsent("I can connect you with our team.")).not.toBeNull();
    expect(inferFormConsent("Here is a general answer about courses.")).toBeNull();
  });

  it("keeps binary clarify options free of the synthetic Something else choice", () => {
    const parsed = splitReply("<<<CLARIFY>>>\nPick one\nYes\nNo\nSomething else\n<<<END_CLARIFY>>>");
    expect(parsed.clarify).toEqual({ question: "Pick one", options: ["Yes", "No"] });
  });
});
