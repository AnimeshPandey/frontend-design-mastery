import { describe, expect, it } from "vitest";

describe("Challenge 1 — allowlist cache key", () => {
  it("keeps only allowed parameters, sorted, and normalises the rest of the URL", async () => {
    // @ts-expect-error challenge
    const { allowlistKey } = await import("./cdn-and-edge-architecture.js");
    const allow = ["page", "sort", "q"];
    expect(allowlistKey("https://Shop.Example/search?sort=price&q=red%20shoes&utm_source=x&page=2#top", allow)).toBe("https://shop.example/search?page=2&q=red+shoes&sort=price");
    expect(allowlistKey("https://shop.example/a/./b/../c?ref=home", allow)).toBe("https://shop.example/a/c");
    expect(allowlistKey("https://shop.example/x?q=b&q=a&Sort=1", allow)).toBe("https://shop.example/x?q=a&q=b");
    expect(allowlistKey("https://shop.example/x?q=caf%C3%A9", allow)).toBe(allowlistKey("https://shop.example/x?q=café", allow));
    expect(allowlistKey("https://shop.example:443/x", allow)).toBe("https://shop.example/x");
  });
});

describe("Challenge 2 — request collapsing", () => {
  it("sends one origin fetch per key while a fetch is in flight", async () => {
    // @ts-expect-error challenge
    const { createCollapsingCache } = await import("./cdn-and-edge-architecture.js");
    const c = createCollapsingCache({ ttlMs: 60_000, fetchMs: 200 });
    expect(c.get("/a", 0)).toEqual({ source: "origin", readyAt: 200 });
    expect(c.get("/a", 50)).toEqual({ source: "waited", readyAt: 200 });
    expect(c.get("/a", 199)).toEqual({ source: "waited", readyAt: 200 });
    expect(c.get("/b", 100)).toEqual({ source: "origin", readyAt: 300 });
    expect(c.get("/a", 200)).toEqual({ source: "hit", readyAt: 200 });
    expect(c.get("/a", 60_199)).toEqual({ source: "hit", readyAt: 60_199 });
    expect(c.get("/a", 60_200)).toEqual({ source: "origin", readyAt: 60_400 });
    expect(c.get("/a", 60_300)).toEqual({ source: "waited", readyAt: 60_400 });
    for (let t = 1_000; t < 1_200; t++) c.get("/c", t);
    expect(c.originFetches()).toBe(4);
  });
});
