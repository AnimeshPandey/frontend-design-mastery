/**
 * Challenges for chapter 22.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — URL sanitizer", () => {
  it("rejects javascript: and data: text/html URLs", async () => {
    // @ts-expect-error challenge export
    const { sanitizeUrl } = await import("./xss-safe-html.js");
    expect(sanitizeUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeUrl("https://example.com")).toBe("https://example.com");
    expect(sanitizeUrl("data:text/html,hi")).toBeNull();
  });
});

describe("Challenge 2 — safe markdown subset", () => {
  it("allows emphasis but strips raw HTML", async () => {
    // @ts-expect-error challenge export
    const { renderMarkdownSafe } = await import("./xss-safe-html.js");
    const html = renderMarkdownSafe("hello **world** <script>x</script>");
    expect(html).toContain("<strong>world</strong>");
    expect(html).not.toContain("<script>");
  });
});
