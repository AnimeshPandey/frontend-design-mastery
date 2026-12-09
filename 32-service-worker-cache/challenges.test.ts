import { describe, expect, it } from "vitest";

describe("Challenge 1 — stale-while-revalidate", () => {
  it("returns cache then updates in background", async () => {
    // @ts-expect-error challenge
    const { createSwrCache } = await import("./service-worker-cache.js");
    const c = createSwrCache();
    c.put("/x", "old");
    const first = c.navigate("/x");
    expect(first.from).toBe("cache");
    expect(first.body).toBe("old");
    c.revalidate("/x", "new");
    expect(c.navigate("/x").body).toBe("new");
  });
});

describe("Challenge 2 — bypass API cache", () => {
  it("never cache-first for /api", async () => {
    // @ts-expect-error challenge
    const { createSmartSw } = await import("./service-worker-cache.js");
    const sw = createSmartSw();
    sw.install("v1", ["/api/x"]);
    sw.activate({ skipWaiting: true });
    expect(sw.navigate("/api/x").from).toBe("network");
  });
});
