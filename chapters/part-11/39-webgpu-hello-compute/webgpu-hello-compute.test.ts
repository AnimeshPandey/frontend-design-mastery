import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { createWebGpuModel, makeFloatRange, sumErrors } from "./webgpu-hello-compute.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("webgpu model", () => {
  it("GPU path is faster than CPU for large n", () => {
    const values = makeFloatRange(100_000);
    const cpu = createWebGpuModel({
      clock: fakeClock(0),
      cpuThroughput: 10_000,
      gpuThroughput: 1_000_000,
      uploadMs: 1,
    }).sumCpu(values);
    const gpu = createWebGpuModel({
      clock: fakeClock(0),
      cpuThroughput: 10_000,
      gpuThroughput: 1_000_000,
      uploadMs: 1,
    }).sumGpu(values);
    expect(gpu.elapsedMs).toBeLessThan(cpu.elapsedMs);
    expect(gpu.sum).toBe(cpu.sum);
  });

  it("falls back when adapter missing", () => {
    const m = createWebGpuModel({ clock: fakeClock(0) });
    m.setAdapter("unavailable");
    const r = m.sumAuto(makeFloatRange(1000));
    expect(r.path).toBe("fallback-cpu");
  });
});

describe("property: every path computes the same sum", () => {
  it("auto, GPU and CPU agree on the sum, and auto falls back exactly when no adapter exists", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const values = Float64Array.from({ length: rng.int(0, 5_000) }, () => rng.int(0, 9));
      const m = createWebGpuModel({ clock: fakeClock() });
      const available = rng.next() < 0.5;
      m.setAdapter(available ? "available" : "unavailable");
      const cpu = m.sumCpu(values);
      const auto = m.sumAuto(values);
      expect(auto.sum).toBe(cpu.sum);
      expect(m.sumGpu(values).sum).toBe(cpu.sum);
      expect(auto.path).toBe(available ? "gpu" : "fallback-cpu");
      if (available) expect(auto.elapsedMs).toBe(5 + Math.max(1, Math.ceil(values.length / 2_000_000)));
    }
  });
});

describe("sumErrors", () => {
  it("loses whole units in f32 above 2^24 unless the sum compensates", () => {
    expect(sumErrors([1_677_721_600, 100, 100])).toEqual({ exact: 16_777_218, errors: [2, 2, 0, 0, 0] });
  });

  it("wraps u32 cents past $42,949,672.95", () => {
    expect(sumErrors([4_294_967_295, 1]).errors[3]).toBe(42_949_672.96);
  });
});
