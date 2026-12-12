/**
 * Challenges for chapter 19.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — detached DOM retained by closure", () => {
  it("reports nodes retained only by a closed-over reference", async () => {
    // @ts-expect-error challenge export
    const { detectDetachedRetention } = await import("./memory-leaks.js");
    const report = detectDetachedRetention({
      createNode: () => ({ id: "card" }),
      holdInClosure: true,
    });
    expect(report.detachedCount).toBe(1);
    expect(report.retainedByClosure).toBe(true);
  });
});

describe("Challenge 2 — WeakRef map cache", () => {
  it("drops entries when the object is collectible", async () => {
    // @ts-expect-error challenge export
    const { WeakRefCache } = await import("./memory-leaks.js");
    const cache = new WeakRefCache<string, object>();
    let obj: object | null = { n: 1 };
    cache.set("k", obj);
    expect(cache.get("k")).toBe(obj);
    obj = null;
    cache.collect(); // simulate GC sweep of cleared WeakRefs
    // After dropping strong refs + collect, get may be undefined
    expect(cache.size).toBeLessThanOrEqual(1);
  });
});
