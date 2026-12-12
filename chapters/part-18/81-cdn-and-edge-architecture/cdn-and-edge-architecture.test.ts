import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { cacheKey, normalize, simulate, taggedWith, traffic, zipf, type Options } from "./cdn-and-edge-architecture.js";

describe("cache keys", () => {
  it("drops tracking parameters and sorts the rest", () => {
    expect(normalize("/products/3?view=grid&utm_source=mail&lang=en&fbclid=9")).toBe("/products/3?lang=en&view=grid");
    expect(normalize("/category/1?gclid=x")).toBe("/category/1");
    const r = { t: 0, pop: 0, url: "/products/3?lang=en&view=grid", user: 6 };
    expect(cacheKey(r, "edge variant")).toBe("/products/3?lang=en&view=grid|signedIn=true|country=1");
    expect(taggedWith("/category/7?lang=en", 57)).toBe(true);
    expect(taggedWith("/products/70?lang=en", 7)).toBe(false);
  });

  it("draws popular items more often", () => {
    const rng = mulberry32(1);
    const counts = [0, 0];
    for (let i = 0; i < 10_000; i++) {
      const k = zipf(rng, 100);
      if (k === 0) counts[0]!++;
      if (k === 99) counts[1]!++;
    }
    expect(counts[0]!).toBeGreaterThan(counts[1]! * 20);
  });
});

describe("layers", () => {
  it("property: each layer never adds origin requests, and stale-while-revalidate never adds latency", () => {
    for (let seed = 0; seed < 10; seed++) {
      const reqs = traffic(mulberry32(seed), 5_000, 120);
      const o = (x: Partial<Options>): Options => ({ cdn: true, key: "normalized URL", shield: false, swr: false, ...x });
      const none = simulate(reqs, o({ cdn: false }));
      const raw = simulate(reqs, o({ key: "raw URL" }));
      const norm = simulate(reqs, o({}));
      const shield = simulate(reqs, o({ shield: true }));
      const swr = simulate(reqs, o({ shield: true, swr: true }));
      expect(none.origin).toBe(5_000);
      expect(raw.origin).toBeLessThanOrEqual(none.origin);
      expect(norm.origin).toBeLessThanOrEqual(raw.origin);
      expect(shield.origin).toBeLessThanOrEqual(norm.origin);
      expect(swr.meanMs).toBeLessThanOrEqual(shield.meanMs);
      expect(swr.waitedForOrigin).toBeLessThanOrEqual(shield.waitedForOrigin);
    }
  });

  it("purges only what matches", () => {
    const reqs = traffic(mulberry32(2), 20_000, 120);
    const base: Options = { cdn: true, key: "normalized URL", shield: true, swr: false };
    const all = simulate(reqs, { ...base, purge: { at: 60, match: () => true } });
    const none = simulate(reqs, { ...base, purge: { at: 60, match: () => false } });
    expect(none.purged).toBe(0);
    expect(all.purged).toBeGreaterThan(1_000);
    expect(all.originAfter).toBeGreaterThan(none.originAfter);
  });
});
