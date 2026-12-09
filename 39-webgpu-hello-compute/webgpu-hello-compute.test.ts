import { describe, expect, it } from "vitest";
import { fakeClock } from "../lib/clock.js";
import { createWebGpuModel, makeFloatRange } from "./webgpu-hello-compute.js";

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
