import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { BUDGET, CLEARING, LAYOUTS, PACKING, agentRun, agentRuns, conversations, cost, histories, layout, pack, packing, prefixCache } from "./context-engineering-and-prompt-caching.js";

const b = (id: string, tokens = 1_000) => ({ id, tokens });

describe("context engineering and prompt caching", () => {
  it("reads a prefix written by an earlier request until its lifetime ends, and a hit renews it", () => {
    const cache = prefixCache(300);
    expect(cache(0, [b("tools"), b("system"), b("u0")])).toEqual({ read: 0, write: 3_000, input: 0 });
    expect(cache(200, [b("tools"), b("system"), b("u0"), b("r0"), b("u1")])).toEqual({ read: 3_000, write: 2_000, input: 0 });
    expect(cache(450, [b("tools"), b("system"), b("u0")])).toEqual({ read: 3_000, write: 0, input: 0 });
    expect(cache(800, [b("tools"), b("system"), b("u0")])).toEqual({ read: 0, write: 3_000, input: 0 });
  });

  it("misses everything after a changed block, and finds no entry more than 20 blocks back", () => {
    const cache = prefixCache(300);
    cache(0, [b("tools"), b("system@0"), b("u0")], [1, 2]);
    expect(cache(10, [b("tools"), b("system@10"), b("u0")]).read).toBe(0);
    const long = Array.from({ length: 25 }, (_, i) => b(`m${i}`, 100));
    cache(20, [b("tools"), b("system"), ...long.slice(0, 2)]);
    expect(cache(30, [b("tools"), b("system"), ...long]).read).toBe(0);
    const withSystemBreakpoint = prefixCache(300);
    withSystemBreakpoint(20, [b("tools"), b("system"), ...long.slice(0, 2)], [1, 3]);
    expect(withSystemBreakpoint(30, [b("tools"), b("system"), ...long], [1, 26]).read).toBe(2_000);
  });

  it("prices writes above plain input and reads far below it", () => {
    expect(cost({ read: 0, write: 1e6, input: 0 })).toBe(3.75);
    expect(cost({ read: 0, write: 1e6, input: 0 }, 3_600)).toBe(6);
    expect(cost({ read: 1e6, write: 0, input: 1e6 })).toBeCloseTo(3.3);
  });

  it("packs within the budget and keeps the newest items when packing newest first", () => {
    const hs = histories(mulberry32(1), 20);
    for (const items of hs)
      for (const how of PACKING.slice(1)) {
        const as = pack(items, how);
        const used = items.reduce((s, it, i) => s + (as[i] === "full" ? it.tokens : as[i] === "summary" ? it.summary : 0), 0);
        expect(used).toBeLessThanOrEqual(BUDGET);
      }
    const newest = pack(hs[0]!, PACKING[1]);
    expect(newest.at(-1)).toBe("full");
    expect(newest.indexOf("full")).toBe(newest.lastIndexOf(null) + 1);
  });

  it("clearing at every step reads less from the cache than clearing in batches", () => {
    const [run] = agentRuns(mulberry32(2), 1);
    const [keep, every, batch] = CLEARING.map((c) => agentRun(run!, c));
    expect(every!.readShare).toBeLessThan(batch!.readShare);
    expect(every!.dollars).toBeGreaterThan(batch!.dollars);
    expect(batch!.peak).toBeLessThanOrEqual(100_000);
    expect(keep!.peak).toBeLessThanOrEqual(180_000);
  });

  it("property: a stable prefix never costs more than no caching or an unstable prefix, and summaries never answer fewer than relevance alone", () => {
    for (let seed = 0; seed < 4; seed++) {
      const convs = conversations(mulberry32(seed), 150);
      const [none, top, , stable] = LAYOUTS.map((l) => layout(mulberry32(seed + 10), convs, l));
      expect(top!.readShare).toBe(0);
      expect(top!.dollarsPer1000).toBeGreaterThan(none!.dollarsPer1000);
      expect(stable!.dollarsPer1000).toBeLessThan(none!.dollarsPer1000);
      expect(stable!.p50).toBeLessThan(none!.p50);
      const hs = histories(mulberry32(seed + 20), 120);
      expect(packing(hs, PACKING[3]).correct).toBeGreaterThanOrEqual(packing(hs, PACKING[2]).correct - 0.03);
    }
  });
});
