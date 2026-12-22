import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { lttb, m4, makeSeries, minMax, pixelError, rangeKept, spikesKept, stride } from "./timeseries-downsampling-and-charts.js";

const series = (...ys: number[]) => Float64Array.from(ys);

describe("downsamplers", () => {
  it("stride takes evenly spaced indexes", () => {
    expect(stride(series(0, 1, 2, 3, 4, 5, 6, 7, 8, 9), 5)).toEqual([0, 2, 4, 6, 8]);
  });

  it("min/max keeps each bucket's extremes in time order, once when they coincide", () => {
    expect(minMax(series(5, 9, 1, 3, 3, 3, 8, 2), 8)).toEqual([0, 1, 2, 3, 4, 6, 7]);
  });

  it("LTTB keeps the first and last points and picks the spike in its bucket", () => {
    const ys = series(0, 0, 0, 0, 9, 0, 0, 0, 0, 0);
    const kept = lttb(ys, 5);
    expect([kept[0], kept.at(-1), kept.length]).toEqual([0, 9, 5]);
    expect(kept).toContain(4);
    expect(lttb(ys, 20)).toHaveLength(10);
  });

  it("measures the share of the value range drawn", () => {
    expect(rangeKept(series(0, 10, 5, 2), [0, 2])).toBe(0.5);
  });

  it("property: LTTB returns increasing indexes, one per bucket, and keeps every spike", () => {
    for (let seed = 0; seed < 30; seed++) {
      const { ys, spikes } = makeSeries(mulberry32(seed), 50_000, 10);
      const kept = lttb(ys, 500);
      const increasing = kept.every((v, i) => i === 0 || v > kept[i - 1]!);
      if (kept.length !== 500 || !increasing || spikesKept(kept, spikes) !== 10) throw new Error(`seed ${seed} lost a spike`);
    }
  });

  it("property: min/max always keeps the global extremes", () => {
    for (let seed = 0; seed < 30; seed++) {
      const { ys } = makeSeries(mulberry32(seed), 20_000, 5);
      if (rangeKept(ys, minMax(ys, 200)) !== 1) throw new Error(`seed ${seed} lost an extreme`);
    }
  });
});

describe("pixelError", () => {
  it("counts the pixels each method gets wrong on a 3 × 5 chart", () => {
    const ys = series(1, 2, 4, 3, 1, 2, 1, 2, 0, 2, 2, 3, 2, 2, 4);
    expect(m4(ys, 12)).toEqual([0, 2, 4, 5, 8, 9, 10, 14]);
    expect(pixelError(ys, 3, 5)).toEqual({
      linePixels: 10,
      methods: [
        { points: 3, missing: 7, extra: 0, wrongPct: 70 },
        { points: 3, missing: 4, extra: 0, wrongPct: 40 },
        { points: 6, missing: 0, extra: 2, wrongPct: 20 },
        { points: 12, missing: 0, extra: 1, wrongPct: 10 },
        { points: 8, missing: 0, extra: 0, wrongPct: 0 },
      ],
    });
  });

  it("property: M4 draws exactly the pixels of every point", () => {
    for (let seed = 0; seed < 10; seed++) {
      const { ys } = makeSeries(mulberry32(seed), 20_000, 5);
      const { missing, extra } = pixelError(ys, 200, 100).methods.at(-1)!;
      if (missing + extra !== 0) throw new Error(`seed ${seed}: M4 got ${missing + extra} pixels wrong`);
    }
  });
});
