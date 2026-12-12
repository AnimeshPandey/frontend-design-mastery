import type { Rng } from "../../../lib/rng.js";

/** A downsampler returns the indexes of the points to draw, in increasing order. */
export type Downsampler = (ys: Float64Array, target: number) => number[];

/** Random walk with noise, plus `spikes` one-point spikes at least n / (2 × spikes) apart. */
export function makeSeries(rng: Rng, n: number, spikes: number) {
  const ys = new Float64Array(n);
  let level = 0;
  for (let i = 0; i < n; i++) {
    level += (rng.next() - 0.5) * 0.2;
    ys[i] = level + (rng.next() - 0.5) * 2;
  }
  const at: number[] = [];
  const slot = Math.floor(n / spikes);
  for (let s = 0; s < spikes; s++) {
    const i = s * slot + rng.int(Math.floor(slot / 4), Math.floor((3 * slot) / 4));
    ys[i] = ys[i]! + (rng.next() < 0.5 ? -1 : 1) * (40 + rng.int(0, 20));
    at.push(i);
  }
  return { ys, spikes: at };
}

export const stride: Downsampler = (ys, target) => {
  const step = ys.length / target;
  return Array.from({ length: target }, (_, k) => Math.floor(k * step));
};

/** Keeps each bucket's minimum and maximum, in the order they occur. */
export const minMax: Downsampler = (ys, target) => {
  const buckets = Math.max(1, Math.floor(target / 2));
  const size = ys.length / buckets;
  const out: number[] = [];
  for (let b = 0; b < buckets; b++) {
    const [from, to] = [Math.floor(b * size), Math.floor((b + 1) * size)];
    let lo = from;
    let hi = from;
    for (let i = from + 1; i < to; i++) {
      if (ys[i]! < ys[lo]!) lo = i;
      if (ys[i]! > ys[hi]!) hi = i;
    }
    out.push(...(lo === hi ? [lo] : lo < hi ? [lo, hi] : [hi, lo]));
  }
  return out;
};

/** Largest-Triangle-Three-Buckets (Steinarsson, 2013): keeps the point forming the largest triangle with its neighbours. */
export const lttb: Downsampler = (ys, target) => {
  const n = ys.length;
  if (target >= n || target < 3) return Array.from({ length: n }, (_, i) => i);
  const out = [0];
  const size = (n - 2) / (target - 2);
  let a = 0;
  for (let b = 0; b < target - 2; b++) {
    const [from, to] = [Math.floor(b * size) + 1, Math.floor((b + 1) * size) + 1];
    const [nFrom, nTo] = [to, Math.min(n, Math.floor((b + 2) * size) + 1)];
    let avgX = 0;
    let avgY = 0;
    for (let i = nFrom; i < nTo; i++) {
      avgX += i;
      avgY += ys[i]!;
    }
    const count = Math.max(1, nTo - nFrom);
    avgX /= count;
    avgY /= count;
    let best = from;
    let area = -1;
    for (let i = from; i < to; i++) {
      const s = Math.abs((a - avgX) * (ys[i]! - ys[a]!) - (a - i) * (avgY - ys[a]!));
      if (s > area) {
        area = s;
        best = i;
      }
    }
    out.push(best);
    a = best;
  }
  out.push(n - 1);
  return out;
};

export const spikesKept = (kept: number[], spikes: number[]) => {
  const set = new Set(kept);
  return spikes.filter((i) => set.has(i)).length;
};

/** Share of the data's full value range that the drawn points still span. */
export function rangeKept(ys: Float64Array, kept: number[]): number {
  let [lo, hi] = [Infinity, -Infinity];
  for (const y of ys) [lo, hi] = [Math.min(lo, y), Math.max(hi, y)];
  const drawn = kept.map((i) => ys[i]!);
  return (Math.max(...drawn) - Math.min(...drawn)) / (hi - lo);
}

export function createStreamingMinMax(bucket: number) {
  let index = 0;
  let start = 0;
  let lo = { i: -1, y: Infinity };
  let hi = { i: -1, y: -Infinity };
  let ready: number[] = [];
  const emit = () => {
    if (lo.i < 0) return;
    ready.push(...(lo.i === hi.i ? [lo.i] : lo.i < hi.i ? [lo.i, hi.i] : [hi.i, lo.i]));
    lo = { i: -1, y: Infinity };
    hi = { i: -1, y: -Infinity };
  };
  return {
    push(y: number) {
      if (y < lo.y) lo = { i: index, y };
      if (y > hi.y) hi = { i: index, y };
      index++;
      if (index - start === bucket) {
        emit();
        start = index;
      }
    },
    flush: emit,
    take(): number[] {
      const out = ready;
      ready = [];
      return out;
    },
  };
}

export function createPyramid(ys: Float64Array) {
  const mins: Float64Array[] = [ys];
  const maxs: Float64Array[] = [ys];
  while (mins.at(-1)!.length > 1) {
    const [pmin, pmax] = [mins.at(-1)!, maxs.at(-1)!];
    const len = Math.ceil(pmin.length / 2);
    const [nmin, nmax] = [new Float64Array(len), new Float64Array(len)];
    for (let i = 0; i < len; i++) {
      const j = Math.min(2 * i + 1, pmin.length - 1);
      nmin[i] = Math.min(pmin[2 * i]!, pmin[j]!);
      nmax[i] = Math.max(pmax[2 * i]!, pmax[j]!);
    }
    mins.push(nmin);
    maxs.push(nmax);
  }
  let visited = 0;
  const range = (from: number, to: number) => {
    visited = 0;
    let [min, max] = [Infinity, -Infinity];
    for (let i = from; i < to; ) {
      let k = 0;
      while (k + 1 < mins.length && i % 2 ** (k + 1) === 0 && i + 2 ** (k + 1) <= to) k++;
      min = Math.min(min, mins[k]![i >> k]!);
      max = Math.max(max, maxs[k]![i >> k]!);
      visited++;
      i += 2 ** k;
    }
    return { min, max };
  };
  return {
    range,
    visited: () => visited,
    columns: (from: number, to: number, width: number) =>
      Array.from({ length: width }, (_, c) => range(from + Math.floor((c * (to - from)) / width), from + Math.floor(((c + 1) * (to - from)) / width))),
  };
}
