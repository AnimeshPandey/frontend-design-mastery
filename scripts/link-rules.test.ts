import { describe, expect, it } from "vitest";
import { chapterOf, checkableFragment, hasAnchor, outcome, samePage, type Status } from "./link-rules.js";

describe("samePage", () => {
  it("ignores scheme, www, locale prefixes, trailing slashes, .html and case", () => {
    expect(samePage("http://www.rfc-editor.org/rfc/rfc9111", "https://www.rfc-editor.org/rfc/rfc9111.html")).toBe(true);
    expect(samePage("https://developer.mozilla.org/docs/Web/API/fetch", "https://developer.mozilla.org/en-US/docs/Web/API/fetch")).toBe(true);
    expect(samePage("https://example.com/guide/", "https://www.example.com/Guide/index.html")).toBe(true);
    expect(samePage("https://example.com/a?x=1", "https://example.com/a")).toBe(true);
  });

  it("flags a move to another path or host", () => {
    expect(samePage("https://web.dev/articles/inp", "https://developer.chrome.com/docs/inp")).toBe(false);
    expect(samePage("https://github.com/a/old-name", "https://github.com/a/new-name")).toBe(false);
    expect(samePage("https://example.com/docs/page", "https://example.com/")).toBe(false);
  });
});

describe("hasAnchor", () => {
  it("finds an id or name, quoted or not, and GitHub's user-content prefix", () => {
    expect(hasAnchor('<h2 id="section-2.2.2">', "section-2.2.2")).toBe(true);
    expect(hasAnchor("<a name=top>", "top")).toBe(true);
    expect(hasAnchor('<h3 id="user-content-install">', "install")).toBe(true);
    expect(hasAnchor('<h2 id="caf%C3%A9">', "caf%C3%A9")).toBe(true);
    expect(hasAnchor('<h2 id="café">', "caf%C3%A9")).toBe(true);
  });

  it("does not match a longer id, another attribute or plain text", () => {
    expect(hasAnchor('<h2 id="section-2.2.20">', "section-2.2.2")).toBe(false);
    expect(hasAnchor('<a href="#install">', "install")).toBe(false);
    expect(hasAnchor("<p>install</p>", "install")).toBe(false);
  });
});

describe("checkableFragment", () => {
  it("skips text fragments and source line anchors", () => {
    expect(checkableFragment("section-4")).toBe(true);
    expect(checkableFragment(":~:text=hello")).toBe(false);
    expect(checkableFragment("L10-L20")).toBe(false);
    expect(checkableFragment("")).toBe(false);
  });
});

describe("outcome", () => {
  it("retries timeouts, network errors, rate limits and server errors", () => {
    for (const s of ["timeout", "network error", 408, 429, 500, 503] as Status[]) expect(outcome(s)).toBe("retry");
  });

  it("calls a missing page or host broken and a refusal unverified", () => {
    for (const s of [404, 410, 400, "host not found"] as Status[]) expect(outcome(s)).toBe("broken");
    for (const s of [401, 403]) expect(outcome(s)).toBe("unverified");
    for (const s of [200, 204]) expect(outcome(s)).toBe("ok");
  });
});

describe("chapterOf", () => {
  it("reads the chapter number from a chapter README path", () => {
    expect(chapterOf("chapters/part-25/128-xs-leaks-and-side-channels/README.md")).toBe("128");
    expect(chapterOf("chapters/part-01/01-debounce-throttle/README.md")).toBe("01");
    expect(chapterOf("docs/GLOSSARY.md")).toBeUndefined();
  });
});
