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


/** M4 (Jugel et al., 2014): each column's first, min, max and last point. */
export const m4: Downsampler = (ys, target) => {
  const columns = Math.max(1, Math.floor(target / 4));
  const size = ys.length / columns;
  const out: number[] = [];
  for (let c = 0; c < columns; c++) {
    const [from, to] = [Math.floor(c * size), Math.floor((c + 1) * size)];
    let lo = from;
    let hi = from;
    for (let i = from + 1; i < to; i++) {
      if (ys[i]! < ys[lo]!) lo = i;
      if (ys[i]! > ys[hi]!) hi = i;
    }
    out.push(...new Set([from, lo, hi, to - 1].sort((a, b) => a - b)));
  }
  return out;
};

export const CHART_WIDTH = 2_000;
export const CHART_HEIGHT = 400;

export const PIXEL_METHODS = [
  { how: "stride, 1 point per column", f: stride, perColumn: 1 },
  { how: "LTTB, 1 point per column", f: lttb, perColumn: 1 },
  { how: "min and max, 2 per column", f: minMax, perColumn: 2 },
  { how: "LTTB, 4 per column", f: lttb, perColumn: 4 },
  { how: "M4 (first, min, max, last), up to 4 per column", f: m4, perColumn: 4 },
] as const;

function line(px: Uint8Array, width: number, x0: number, y0: number, x1: number, y1: number) {
  const [dx, dy] = [Math.abs(x1 - x0), -Math.abs(y1 - y0)];
  const [sx, sy] = [x0 < x1 ? 1 : -1, y0 < y1 ? 1 : -1];
  let err = dx + dy;
  for (;;) {
    px[y0 * width + x0] = 1;
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) [err, x0] = [err + dy, x0 + sx];
    if (e2 <= dx) [err, y0] = [err + dx, y0 + sy];
  }
}

/** One-pixel line through the kept points, on the full data's y-axis. */
export function rasterize(ys: Float64Array, kept: number[], width: number, height: number): Uint8Array {
  let [lo, hi] = [Infinity, -Infinity];
  for (const y of ys) [lo, hi] = [Math.min(lo, y), Math.max(hi, y)];
  const at = (i: number) => [Math.floor((i * width) / ys.length), Math.round(((ys[i]! - lo) / (hi - lo || 1)) * (height - 1))] as const;
  const px = new Uint8Array(width * height);
  let [x0, y0] = at(kept[0]!);
  for (const i of kept) {
    const [x1, y1] = at(i);
    line(px, width, x0, y0, x1, y1);
    [x0, y0] = [x1, y1];
  }
  return px;
}

/** Pixels each method gets wrong against drawing every point. */
export function pixelError(ys: Float64Array, width: number, height: number) {
  const truth = rasterize(ys, Array.from(ys.keys()), width, height);
  const linePixels = truth.reduce((a, b) => a + b, 0);
  const methods = PIXEL_METHODS.map((m) => {
    const kept = m.f(ys, m.perColumn * width);
    const drawn = rasterize(ys, kept, width, height);
    let [missing, extra] = [0, 0];
    for (let p = 0; p < truth.length; p++) {
      if (truth[p]! > drawn[p]!) missing++;
      else if (drawn[p]! > truth[p]!) extra++;
    }
    return { points: kept.length, missing, extra, wrongPct: Math.round(((missing + extra) / linePixels) * 1000) / 10 };
  });
  return { linePixels, methods };
}
