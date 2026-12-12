import { describe, expect, it } from "vitest";

describe("Challenge 1 — origin allowlist matcher", () => {
  it("matches exact origins and subdomain wildcards on scheme, host boundary and port", async () => {
    // @ts-expect-error challenge
    const { createOriginMatcher } = await import("./cors-and-preflight.js");
    const allow = createOriginMatcher(["https://app.example.com", "https://*.preview.example.com", "http://localhost:5173"]);
    expect(allow("https://app.example.com")).toBe("https://app.example.com");
    expect(allow("https://app.example.com:443")).toBe("https://app.example.com:443");
    expect(allow("https://pr-12.preview.example.com")).toBe("https://pr-12.preview.example.com");
    expect(allow("https://a.b.preview.example.com")).toBe("https://a.b.preview.example.com");
    expect(allow("http://localhost:5173")).toBe("http://localhost:5173");
    for (const bad of [
      "https://preview.example.com",
      "https://evilpreview.example.com",
      "https://pr-12.preview.example.com.evil.test",
      "http://pr-12.preview.example.com",
      "http://app.example.com",
      "https://app.example.com:8443",
      "http://localhost:3000",
      "null",
      "not a url",
      "",
    ])
      expect(allow(bad)).toBe(null);
  });
});

describe("Challenge 2 — shared cache that honours Vary", () => {
  it("keys stored responses on the request headers the response varies on", async () => {
    // @ts-expect-error challenge
    const { createVaryCache } = await import("./cors-and-preflight.js");
    const cache = createVaryCache();
    const app = { url: "/api/config", headers: { Origin: "https://app.example.com", "Accept-Encoding": "br" } };
    const admin = { url: "/api/config", headers: { origin: "https://admin.example.com", "accept-encoding": "br" } };
    cache.put(app, { body: "for app", headers: { vary: "Origin, Accept-Encoding" } });
    expect(cache.match(app)?.body).toBe("for app");
    expect(cache.match({ url: "/api/config", headers: { ORIGIN: "https://app.example.com", "accept-encoding": "br" } })?.body).toBe("for app");
    expect(cache.match(admin)).toBe(undefined);
    cache.put(admin, { body: "for admin", headers: { Vary: "origin,accept-encoding" } });
    expect([cache.match(app)?.body, cache.match(admin)?.body]).toEqual(["for app", "for admin"]);
    expect(cache.match({ url: "/api/config", headers: { origin: "https://app.example.com" } })).toBe(undefined);
    cache.put({ url: "/plain", headers: {} }, { body: "same for all", headers: {} });
    expect(cache.match({ url: "/plain", headers: { origin: "https://x.test" } })?.body).toBe("same for all");
    cache.put({ url: "/never", headers: {} }, { body: "x", headers: { vary: "*" } });
    expect(cache.match({ url: "/never", headers: {} })).toBe(undefined);
  });
});
