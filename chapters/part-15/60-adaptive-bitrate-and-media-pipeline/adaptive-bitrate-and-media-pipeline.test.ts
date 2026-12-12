import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { LADDER, bufferRule, fixedRule, makeTrace, qoe, simulate, throughputRule } from "./adaptive-bitrate-and-media-pipeline.js";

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
