import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { LADDER, bufferRule, makeTrace, simulate, throughputRule } from "./adaptive-bitrate-and-media-pipeline.js";

describe("Challenge 1 — hybrid ABR with hysteresis", () => {
  it("never stalls on a 60 s buffer, switches less than buffer-based, climbs one rung at a time and scores best", async () => {
    // @ts-expect-error challenge
    const { hybridRule } = await import("./adaptive-bitrate-and-media-pipeline.js");
    const total = { hybrid: [0, 0, 0], tput: [0, 0, 0], buf: [0, 0, 0] };
    for (let seed = 0; seed < 100; seed++) {
      const trace = makeTrace(mulberry32(seed), 600);
      for (const [k, rule] of [["hybrid", hybridRule], ["tput", throughputRule], ["buf", bufferRule(8, 54)]] as const) {
        const s = simulate(trace, rule, 75, 60);
        total[k][0] += s.stalls;
        total[k][1] += s.switches;
        total[k][2] += s.qoe;
        if (k === "hybrid") {
          const rungs = s.bitrates.map((b) => LADDER.indexOf(b));
          expect(rungs.slice(1).every((r, i) => r - rungs[i]! <= 1)).toBe(true);
        }
      }
    }
    expect(total.hybrid[0]).toBe(0);
    expect(total.hybrid[1]).toBeLessThan(total.buf[1]);
    expect(total.hybrid[2]).toBeGreaterThan(Math.max(total.tput[2], total.buf[2]));
  });
});

describe("Challenge 2 — segment prefetch cache", () => {
  it("keeps prefetched segments by size with least-recently-used eviction", async () => {
    // @ts-expect-error challenge
    const { createSegmentCache } = await import("./adaptive-bitrate-and-media-pipeline.js");
    const cache = createSegmentCache(60_000);
    cache.put(0, 6_000);
    cache.put(1, 6_000);
    expect(cache.has(0, 6_000)).toBe(true);
    expect(cache.has(0, 3_000)).toBe(false);
    cache.put(2, 3_000);
    expect(cache.used()).toBe(60_000);
    cache.put(3, 1_500);
    expect([cache.has(1, 6_000), cache.has(0, 6_000), cache.has(3, 1_500)]).toEqual([false, true, true]);
    expect(cache.used()).toBe(42_000);

    const small = createSegmentCache(20_000);
    small.put(5, 6_000);
    expect([small.has(5, 6_000), small.used()]).toEqual([false, 0]);

    const rng = mulberry32(9);
    const c = createSegmentCache(50_000);
    for (let i = 0; i < 2_000; i++) {
      const [index, bitrate] = [rng.int(0, 30), LADDER[rng.int(0, 4)]!];
      if (rng.next() < 0.5) {
        c.put(index, bitrate);
        expect(c.has(index, bitrate)).toBe(true);
      } else c.has(index, bitrate);
      expect(c.used()).toBeLessThanOrEqual(50_000);
    }
  });
});
