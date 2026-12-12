import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

type Blk = { id: string; tokens: number; breakpoint?: boolean };
const blk = (id: string, tokens: number, breakpoint = false): Blk => (breakpoint ? { id, tokens, breakpoint } : { id, tokens });
const turn = (n: number) => Array.from({ length: n }, (_, i) => blk(`m${i}`, 200));

describe("Challenge 1 — account for a prompt cache, request by request", () => {
  it("reads the longest live prefix, renews it on a hit, and lets a 1-hour entry outlive a long gap", async () => {
    // @ts-expect-error challenge
    const { cacheUsage } = await import("./context-engineering-and-prompt-caching.js");
    const base = [blk("tools", 6_000), blk("system", 3_000, true)];
    const reqs = [
      { at: 0, blocks: [...base, blk("u0", 500, true)] },
      { at: 240, blocks: [...base, blk("u0", 500), blk("r0", 700), blk("u1", 400, true)] },
      { at: 480, blocks: [...base, blk("u0", 500), blk("r0", 700), blk("u1", 400), blk("r1", 600), blk("u2", 300, true)] },
      { at: 1_800, blocks: [...base, blk("u0", 500), blk("r0", 700), blk("u1", 400), blk("r1", 600), blk("u2", 300, true)] },
      { at: 1_900, ttl: 3_600, blocks: [...base, blk("q", 100, true)] },
      { at: 4_000, ttl: 3_600, blocks: [...base, blk("q", 100, true)] },
    ];
    expect(cacheUsage(reqs)).toEqual([
      { read: 0, write: 9_500, input: 0 },
      { read: 9_500, write: 1_100, input: 0 },
      { read: 10_600, write: 900, input: 0 },
      { read: 0, write: 11_500, input: 0 },
      { read: 9_000, write: 100, input: 0 },
      { read: 9_100, write: 0, input: 0 },
    ]);
  });

  it("keeps an earlier breakpoint's prefix when a later block changes, and counts tokens after the last breakpoint as plain input", async () => {
    // @ts-expect-error challenge
    const { cacheUsage } = await import("./context-engineering-and-prompt-caching.js");
    const r = cacheUsage([
      { at: 0, blocks: [blk("tools", 6_000, true), blk("system@0", 3_000, true), blk("u0", 500)] },
      { at: 60, blocks: [blk("tools", 6_000, true), blk("system@60", 3_000, true), blk("u0", 500)] },
      { at: 70, blocks: [blk("tools", 6_001, true), blk("system@60", 3_000, true), blk("u0", 500)] },
    ]);
    expect(r).toEqual([
      { read: 0, write: 9_000, input: 500 },
      { read: 6_000, write: 3_000, input: 500 },
      { read: 0, write: 9_001, input: 500 },
    ]);
  });

  it("looks back at most 20 blocks from each breakpoint and skips prefixes below the minimum", async () => {
    // @ts-expect-error challenge
    const { cacheUsage } = await import("./context-engineering-and-prompt-caching.js");
    const first = [blk("tools", 6_000), blk("system", 3_000), ...turn(2)];
    first[3] = { ...first[3]!, breakpoint: true };
    const grown = [blk("tools", 6_000), blk("system", 3_000), ...turn(25)];
    grown[26] = { ...grown[26]!, breakpoint: true };
    expect(cacheUsage([{ at: 0, blocks: first }, { at: 10, blocks: grown }])[1]).toEqual({ read: 0, write: 14_000, input: 0 });
    const marked = grown.map((b, i) => (i === 1 ? { ...b, breakpoint: true } : b));
    expect(cacheUsage([{ at: 0, blocks: first }, { at: 10, blocks: marked }])[1]).toEqual({ read: 0, write: 14_000, input: 0 });
    expect(cacheUsage([{ at: 0, blocks: marked }, { at: 10, blocks: [...marked, blk("m25", 200, true)] }])[1]).toEqual({ read: 14_000, write: 200, input: 0 });
    expect(cacheUsage([{ at: 0, blocks: [blk("small", 900, true), blk("u", 300)] }], { minTokens: 1_024 })).toEqual([{ read: 0, write: 0, input: 1_200 }]);
    expect(() => cacheUsage([{ at: 0, blocks: Array.from({ length: 5 }, (_, i) => blk(`b${i}`, 2_000, true)) }])).toThrow(RangeError);
  });
});

type Item = { id: string; tokens: number; value: number; summary?: { tokens: number; value: number }; pinned?: boolean };

const brute = (items: Item[], budget: number) => {
  let best = 0;
  const walk = (i: number, tokens: number, value: number): void => {
    if (tokens > budget) return;
    if (i === items.length) return void (best = Math.max(best, value));
    const it = items[i]!;
    walk(i + 1, tokens + it.tokens, value + it.value);
    if (it.pinned) return;
    walk(i + 1, tokens, value);
    if (it.summary) walk(i + 1, tokens + it.summary.tokens, value + it.summary.value);
  };
  walk(0, 0, 0);
  return best;
};

describe("Challenge 2 — pack a context window exactly, with summaries", () => {
  it("beats taking the most valuable item first, and lists choices in history order", async () => {
    // @ts-expect-error challenge
    const { packContext } = await import("./context-engineering-and-prompt-caching.js");
    const items: Item[] = [
      { id: "a", tokens: 1_000, value: 5, summary: { tokens: 100, value: 3 } },
      { id: "b", tokens: 800, value: 4, summary: { tokens: 80, value: 2.5 } },
      { id: "c", tokens: 600, value: 3 },
    ];
    expect(packContext(items, 1_200)).toEqual({ chosen: [{ id: "a", as: "summary" }, { id: "b", as: "summary" }, { id: "c", as: "full" }], tokens: 780, value: 8.5 });
    expect(packContext(items, 500)).toEqual({ chosen: [{ id: "a", as: "summary" }, { id: "b", as: "summary" }], tokens: 180, value: 5.5 });
  });

  it("always keeps pinned items in full, and refuses a budget the pinned items do not fit", async () => {
    // @ts-expect-error challenge
    const { packContext } = await import("./context-engineering-and-prompt-caching.js");
    const items: Item[] = [
      { id: "old", tokens: 900, value: 6, summary: { tokens: 90, value: 2 } },
      { id: "latest", tokens: 400, value: 1, pinned: true },
    ];
    expect(packContext(items, 1_000)).toEqual({ chosen: [{ id: "old", as: "summary" }, { id: "latest", as: "full" }], tokens: 490, value: 3 });
    expect(() => packContext(items, 300)).toThrow(RangeError);
  });

  it("finds the best value on random histories, never over budget", async () => {
    // @ts-expect-error challenge
    const { packContext } = await import("./context-engineering-and-prompt-caching.js");
    const rng = mulberry32(105);
    for (let t = 0; t < 40; t++) {
      const items: Item[] = Array.from({ length: 8 }, (_, i) => {
        const tokens = 50 * rng.int(2, 30);
        const value = rng.int(1, 40) / 4;
        return rng.next() < 0.6 ? { id: `i${i}`, tokens, value, summary: { tokens: 50 * rng.int(1, 3), value: Math.round(value * 40 * rng.next()) / 100 } } : { id: `i${i}`, tokens, value };
      });
      const budget = 50 * rng.int(10, 40);
      const r = packContext(items, budget);
      expect(r.tokens).toBeLessThanOrEqual(budget);
      expect(r.value).toBeCloseTo(brute(items, budget), 6);
    }
  });
});
