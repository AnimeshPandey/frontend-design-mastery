import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { makeSeries, minMax } from "./timeseries-downsampling-and-charts.js";

describe("Challenge 1 — streaming decimation", () => {
  it("emits the same min/max indexes as the batch version, one value at a time", async () => {
    // @ts-expect-error challenge
    const { createStreamingMinMax } = await import("./timeseries-downsampling-and-charts.js");
    for (let seed = 0; seed < 10; seed++) {
      const { ys } = makeSeries(mulberry32(seed), 40_000, 8);
      const s = createStreamingMinMax(200);
      const out: number[] = [];
      for (const y of ys) {
        s.push(y);
        out.push(...s.take());
      }
      s.flush();
      out.push(...s.take());
      expect(out).toEqual(minMax(ys, 400));
    }
    const s = createStreamingMinMax(4);
    for (const y of [3, 3, 3, 3, 1, 7, 2]) s.push(y);
    expect(s.take()).toEqual([0]);
    s.flush();
    expect(s.take()).toEqual([4, 5]);
  });
});

describe("Challenge 2 — zoom pyramid", () => {
  it("answers min/max over any range from precomputed levels, reading few cells", async () => {
    // @ts-expect-error challenge
    const { createPyramid } = await import("./timeseries-downsampling-and-charts.js");
    const { ys } = makeSeries(mulberry32(4), 100_000, 10);
    const p = createPyramid(ys);
    const rng = mulberry32(8);
    for (let q = 0; q < 200; q++) {
      const from = rng.int(0, 99_000);
      const to = rng.int(from + 1, 100_000);
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = from; i < to; i++) [lo, hi] = [Math.min(lo, ys[i]!), Math.max(hi, ys[i]!)];
      expect(p.range(from, to)).toEqual({ min: lo, max: hi });
      expect(p.visited()).toBeLessThanOrEqual(34);
    }
    const cols = p.columns(1_000, 9_000, 400);
    expect(cols).toHaveLength(400);
    expect(cols[3]).toEqual(p.range(1_060, 1_080));
  });
});
