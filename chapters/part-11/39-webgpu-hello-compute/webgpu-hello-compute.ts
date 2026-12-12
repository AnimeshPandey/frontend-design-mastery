/**
 * WebGPU hello-compute model — CPU vs fake GPU dispatch; adapter fallback.
 */
import type { Rng } from "../../../lib/rng.js";
import type { Clock } from "../../../lib/clock.js";
import { realClock } from "../../../lib/clock.js";

export type AdapterStatus = "available" | "unavailable";

export type ComputeResult = {
  path: "cpu" | "gpu" | "fallback-cpu";
  elapsedMs: number;
  sum: number;
};

export type WebGpuModel = {
  setAdapter(status: AdapterStatus): void;
  adapter(): AdapterStatus;
  /** Sum n floats on CPU (fake cost = n / throughput). */
  sumCpu(values: Float64Array): ComputeResult;
  /** Fake GPU dispatch with upload + kernel cost model. */
  sumGpu(values: Float64Array): ComputeResult;
  /** Prefer GPU; fall back to CPU if no adapter. */
  sumAuto(values: Float64Array): ComputeResult;
};

export function createWebGpuModel(opts?: {
  clock?: Clock;
  /** CPU floats/ms throughput. */
  cpuThroughput?: number;
  /** GPU kernel floats/ms. */
  gpuThroughput?: number;
  /** Fixed upload overhead ms. */
  uploadMs?: number;
}): WebGpuModel {
  const clock = opts?.clock ?? realClock();
  const cpuThroughput = opts?.cpuThroughput ?? 50_000;
  const gpuThroughput = opts?.gpuThroughput ?? 2_000_000;
  const uploadMs = opts?.uploadMs ?? 5;
  let adapter: AdapterStatus = "available";

  const sumValues = (values: Float64Array) => {
    let s = 0;
    for (let i = 0; i < values.length; i++) s += values[i]!;
    return s;
  };

  return {
    setAdapter(s) {
      adapter = s;
    },
    adapter: () => adapter,
    sumCpu(values) {
      const start = clock.now();
      const sum = sumValues(values);
      const elapsedMs = Math.max(1, Math.ceil(values.length / cpuThroughput));
      if ("advance" in clock && typeof (clock as { advance?: (n: number) => void }).advance === "function") {
        (clock as { advance: (n: number) => void }).advance(elapsedMs);
      }
      void start;
      return { path: "cpu", elapsedMs, sum };
    },
    sumGpu(values) {
      if (adapter === "unavailable") {
        return { ...this.sumCpu(values), path: "fallback-cpu" };
      }
      const sum = sumValues(values);
      const kernelMs = Math.max(1, Math.ceil(values.length / gpuThroughput));
      const elapsedMs = uploadMs + kernelMs;
      if ("advance" in clock && typeof (clock as { advance?: (n: number) => void }).advance === "function") {
        (clock as { advance: (n: number) => void }).advance(elapsedMs);
      }
      return { path: "gpu", elapsedMs, sum };
    },
    sumAuto(values) {
      if (adapter === "unavailable") {
        const r = this.sumCpu(values);
        return { ...r, path: "fallback-cpu" };
      }
      return this.sumGpu(values);
    },
  };
}

export function makeFloatRange(n: number): Float64Array {
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) a[i] = i % 10;
  return a;
}

// Whole-cent prices from $0.01 to $100.00, about $50 on average.
export function priceCents(rng: Rng, n: number): number[] {
  return Array.from({ length: n }, () => 1 + Math.floor(rng.next() * 10_000));
}

const f = Math.fround;

export const SUMS: { how: string; total: (cents: number[]) => number }[] = [
  {
    how: "f32, one running total",
    total: (c) => c.reduce((s, x) => f(s + f(x / 100)), 0),
  },
  {
    how: "f32, pairwise reduction as a GPU workgroup does",
    total: (c) => {
      let a = c.map((x) => f(x / 100));
      while (a.length > 1) a = Array.from({ length: Math.ceil(a.length / 2) }, (_, i) => f(a[2 * i]! + (a[2 * i + 1] ?? 0)));
      return a[0] ?? 0;
    },
  },
  {
    how: "f32, Kahan compensated loop",
    total: (c) => {
      let s = 0;
      let comp = 0;
      for (const x of c) {
        const y = f(f(x / 100) - comp);
        const t = f(s + y);
        comp = f(f(t - s) - y);
        s = t;
      }
      return s;
    },
  },
  { how: "u32 whole cents", total: (c) => c.reduce((s, x) => (s + x) >>> 0, 0) / 100 },
  { how: "f64 (a JavaScript number), one running total", total: (c) => c.reduce((s, x) => s + x / 100, 0) },
];

export function sumErrors(cents: number[]) {
  const exact = cents.reduce((a, b) => a + b, 0) / 100;
  return { exact, errors: SUMS.map((m) => Math.abs(m.total(cents) - exact)) };
}

export function createUploadBudget(opts: { maxBytes: number }) {
  let used = 0;
  return {
    upload(data: ArrayBufferView) {
      if (used + data.byteLength > opts.maxBytes) {
        return { ok: false, used, reason: `upload of ${data.byteLength} B exceeds the ${opts.maxBytes} B budget` };
      }
      used += data.byteLength;
      return { ok: true, used };
    },
    release(bytes: number) {
      used = Math.max(0, used - bytes);
    },
    used: () => used,
  };
}

export function detectWebGpu(env: { hasNavigatorGpu: boolean; adapter?: boolean; device?: boolean }) {
  const steps: string[] = [];
  if (!env.hasNavigatorGpu) return { path: "cpu" as const, steps, failedAt: "navigator.gpu" };
  steps.push("navigator.gpu");
  if (env.adapter === false) return { path: "cpu" as const, steps, failedAt: "requestAdapter" };
  steps.push("adapter");
  if (env.device === false) return { path: "cpu" as const, steps, failedAt: "requestDevice" };
  steps.push("device", "queue");
  return { path: "gpu" as const, steps, failedAt: null };
}
