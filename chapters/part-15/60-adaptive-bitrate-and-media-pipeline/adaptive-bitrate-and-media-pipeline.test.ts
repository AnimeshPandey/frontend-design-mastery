import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { BUFFER_CAPS, LADDER, bufferCost, bufferRule, fixedRule, makeTrace, qoe, simulate, throughputRule } from "./adaptive-bitrate-and-media-pipeline.js";

describe("rules", () => {
  it("the throughput rule picks the highest rung under 90% of the last measurement", () => {
    expect(throughputRule({ buffer: 10, throughputs: [], last: 0 })).toBe(0);
    expect(throughputRule({ buffer: 10, throughputs: [9_000, 1_800], last: 0 })).toBe(2);
    expect(throughputRule({ buffer: 10, throughputs: [300], last: 0 })).toBe(0);
  });

  it("the buffer rule maps the reservoir, the cushion and the space between", () => {
    const rule = bufferRule(8, 24);
    expect([4, 8, 12, 16, 23, 24, 40].map((buffer) => rule({ buffer, throughputs: [], last: 0 }))).toEqual([0, 0, 1, 2, 3, 4, 4]);
  });
});

describe("player simulation", () => {
  it("a steady 2 Mbps link at 1500 kbps never stalls and starts after the first segment", () => {
    const s = simulate(Array(600).fill(2_000), fixedRule(2), 20);
    expect(s.bitrates).toEqual(Array(20).fill(1_500));
    expect([s.stalls, s.switches, s.startupS]).toEqual([0, 0, 3]);
  });

  it("a link slower than the bitrate stalls", () => {
    const s = simulate(Array(600).fill(1_000), fixedRule(2), 20);
    expect(s.stalls).toBeGreaterThan(0);
    expect(s.qoe).toBeLessThan(qoe(Array(20).fill(1_500), 0, 3));
  });

  it("property: every session plays every segment, stalls only with stalled time, and buffer-based never stalls on a 60 s buffer", () => {
    for (let seed = 0; seed < 40; seed++) {
      const trace = makeTrace(mulberry32(seed), 600);
      for (const rule of [throughputRule, bufferRule(8, 54)]) {
        const s = simulate(trace, rule, 40, 60);
        const ok = s.bitrates.length === 40 && s.bitrates.every((b) => LADDER.includes(b)) && s.stalls > 0 === s.stallS > 0;
        if (!ok) throw new Error(`seed ${seed} produced an impossible session`);
      }
      if (simulate(trace, bufferRule(8, 54), 40, 60).stalls) throw new Error(`seed ${seed} stalled with a 60 s buffer`);
    }
  });
});

describe("bufferCost", () => {
  it("a link that fetches a segment in one tick holds the buffer between the cap and the cap plus one segment", () => {
    expect(BUFFER_CAPS.map((cap) => bufferCost([[32_000]], cap, fixedRule(1), 20))).toEqual([
      { stalls: 0, kbps: 800, qoe: 0.77, wastedMB: 1.07, wastedPct: 21, peakMB: 1.3 },
      { stalls: 0, kbps: 800, qoe: 0.77, wastedMB: 1.87, wastedPct: 32, peakMB: 2.3 },
      { stalls: 0, kbps: 800, qoe: 0.77, wastedMB: 2.54, wastedPct: 39, peakMB: 3.3 },
      { stalls: 0, kbps: 800, qoe: 0.77, wastedMB: 3.77, wastedPct: 49, peakMB: 6.3 },
      { stalls: 0, kbps: 800, qoe: 0.77, wastedMB: 3.95, wastedPct: 50, peakMB: 7.8 },
    ]);
  });

  it("from 30 s up, the throughput rule's stalls all come in the first 48 s, at the same moments whatever the cap", () => {
    const at = (cap: number) => Array.from({ length: 100 }, (_, seed) => simulate(makeTrace(mulberry32(seed), 600), throughputRule, 75, cap).stallsAtS);
    const base = at(30);
    expect(base.flat()).toHaveLength(18);
    expect(base.flat().every((s) => s <= 48)).toBe(true);
    expect([at(60), at(120)]).toEqual([base, base]);
  });
});
