import { describe, expect, it } from "vitest";

describe("Challenge 1: match a URL against an extension match pattern", () => {
  it("handles schemes, subdomain wildcards and path globs", async () => {
    // @ts-expect-error challenge
    const { matchesPattern } = await import("./browser-extensions.js");
    expect(matchesPattern("https://*.example.com/*", "https://example.com/")).toBe(true);
    expect(matchesPattern("https://*.example.com/*", "https://a.b.example.com/x?y=1")).toBe(true);
    expect(matchesPattern("https://*.example.com/*", "https://badexample.com/")).toBe(false);
    expect(matchesPattern("*://app.example.com/inbox*", "http://app.example.com/inbox/42")).toBe(true);
    expect(matchesPattern("*://app.example.com/inbox*", "http://app.example.com/settings")).toBe(false);
    expect(matchesPattern("*://*/*", "file:///etc/hosts")).toBe(false);
    expect(matchesPattern("https://*/foo*", "https://x.org/foobar")).toBe(true);
  });

  it("matches every port unless one is given, and treats <all_urls> as http, https and file", async () => {
    // @ts-expect-error challenge
    const { matchesPattern } = await import("./browser-extensions.js");
    expect(matchesPattern("http://localhost/*", "http://localhost:5173/app")).toBe(true);
    expect(matchesPattern("http://localhost:8080/*", "http://localhost:5173/app")).toBe(false);
    expect(matchesPattern("http://localhost:8080/*", "http://localhost:8080/")).toBe(true);
    expect(matchesPattern("<all_urls>", "file:///tmp/a.html")).toBe(true);
    expect(matchesPattern("<all_urls>", "chrome://settings/")).toBe(false);
    expect(() => matchesPattern("https://app.*.com/*", "https://app.x.com/")).toThrow(/app\.\*\.com/);
  });
});

describe("Challenge 2: list host access an update adds", () => {
  it("returns new patterns the old ones do not cover, in order, once each", async () => {
    // @ts-expect-error challenge
    const { addedHostAccess } = await import("./browser-extensions.js");
    expect(
      addedHostAccess(
        ["https://*.example.com/*", "https://docs.example.org/*"],
        ["https://app.example.com/*", "https://example.com/inbox/*", "*://docs.example.org/*", "https://cdn.vendor.net/*", "https://cdn.vendor.net/a/*"],
      ),
    ).toEqual(["*://docs.example.org/*", "https://cdn.vendor.net/*"]);
  });

  it("treats <all_urls> and the * scheme and host correctly", async () => {
    // @ts-expect-error challenge
    const { addedHostAccess } = await import("./browser-extensions.js");
    expect(addedHostAccess(["<all_urls>"], ["https://*/*", "file:///*"])).toEqual([]);
    expect(addedHostAccess(["*://*/*"], ["https://a.com/*", "file:///*", "<all_urls>"])).toEqual(["file:///*", "<all_urls>"]);
    expect(addedHostAccess(["https://a.com/*"], ["https://*.a.com/*"])).toEqual(["https://*.a.com/*"]);
    expect(addedHostAccess([], [])).toEqual([]);
  });
});
