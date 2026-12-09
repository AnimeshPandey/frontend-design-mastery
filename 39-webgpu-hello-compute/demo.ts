import { fakeClock } from "../lib/clock.js";
import { result, section, table } from "../lib/demo-format.js";
import { createWebGpuModel, makeFloatRange } from "./webgpu-hello-compute.js";

const values = makeFloatRange(10_000_000);
const clock = fakeClock(0);
const gpu = createWebGpuModel({
  clock,
  cpuThroughput: 50_000,
  gpuThroughput: 2_000_000,
  uploadMs: 5,
});

const cpu = gpu.sumCpu(values);
const clock2 = fakeClock(0);
const gpuModel = createWebGpuModel({
  clock: clock2,
  cpuThroughput: 50_000,
  gpuThroughput: 2_000_000,
  uploadMs: 5,
});
const onGpu = gpuModel.sumGpu(values);

const clock3 = fakeClock(0);
const noAdapter = createWebGpuModel({ clock: clock3, cpuThroughput: 50_000 });
noAdapter.setAdapter("unavailable");
const fallback = noAdapter.sumAuto(values);

section("SIMULATION: sum 10M floats — CPU vs fake GPU; adapter fallback");
section("[1/3] Paths");
table(
  ["path", "elapsedMs", "sum"],
  [
    [cpu.path, cpu.elapsedMs, cpu.sum],
    [onGpu.path, onGpu.elapsedMs, onGpu.sum],
    [fallback.path, fallback.elapsedMs, fallback.sum],
  ],
);
section("[2/3] What changed");
section("  GPU model pays upload + fast kernel; CPU scales with throughput.");
section("  Missing adapter falls back to CPU without throwing.");
section("[3/3] What the numbers mean");
section("  Feature-detect adapters; GPU is not free (upload/memory limits).");
result([
  `CPU ${cpu.elapsedMs}ms vs GPU ${onGpu.elapsedMs}ms; fallback=${fallback.path}.`,
  "Fake WebGPU dispatch beats CPU when the adapter exists.",
]);
