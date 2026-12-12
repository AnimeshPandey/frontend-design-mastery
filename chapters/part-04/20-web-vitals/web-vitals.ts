/**
 * Synthetic-trace models for LCP, INP, and CLS.
 */

import type { Rng } from "../../../lib/rng.js";
export type PaintEvent = {
  type: "paint";
  atMs: number;
  elementId: string;
  size: number; // area
};

export type LongTaskEvent = {
  type: "long-task";
  atMs: number;
  durationMs: number;
};

export type ShiftEvent = {
  type: "shift";
  atMs: number;
  score: number;
};

export type InteractionEvent = {
  type: "interaction";
  atMs: number;
  /** input delay + processing + presentation */
  durationMs: number;
};

export type TraceEvent =
  | PaintEvent
  | LongTaskEvent
  | ShiftEvent
  | InteractionEvent;

export type Trace = {
  events: TraceEvent[];
};

export function largestContentfulPaint(trace: Trace): {
  elementId: string | null;
  lcpMs: number | null;
  size: number;
} {
  let best: PaintEvent | null = null;
  for (const e of trace.events) {
    if (e.type !== "paint") continue;
    if (!best || e.size > best.size || (e.size === best.size && e.atMs > best.atMs)) {
      best = e;
    }
  }
  // LCP time is the paint time of the largest element (simplified).
  return {
    elementId: best?.elementId ?? null,
    lcpMs: best?.atMs ?? null,
    size: best?.size ?? 0,
  };
}

export function interactionToNextPaint(trace: Trace): number {
  let worst = 0;
  for (const e of trace.events) {
    if (e.type === "interaction") {
      worst = Math.max(worst, e.durationMs);
    }
  }
  // Long tasks overlapping interactions inflate INP in this model.
  for (const e of trace.events) {
    if (e.type !== "long-task") continue;
    for (const i of trace.events) {
      if (i.type !== "interaction") continue;
      if (e.atMs <= i.atMs && e.atMs + e.durationMs >= i.atMs) {
        worst = Math.max(worst, i.durationMs + e.durationMs);
      }
    }
  }
  return worst;
}

export function cumulativeLayoutShift(trace: Trace): number {
  let sum = 0;
  for (const e of trace.events) {
    if (e.type === "shift") sum += e.score;
  }
  return sum;
}

export type Visit = { cpu: number; latencies: number[] };

// 40% fast devices, 40% mid-range (2.5x slower), 20% low-end (6x); 5% of interactions overlap a long task.
export function fieldVisits(rng: Rng, n: number): Visit[] {
  const exp = (mean: number) => -Math.log(1 - rng.next()) * mean;
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const cpu = r < 0.4 ? 1 : r < 0.8 ? 2.5 : 6;
    const count = 1 + Math.floor(exp(30));
    const latencies = Array.from({ length: count }, () => Math.round(cpu * (24 + exp(16) + (rng.next() < 0.05 ? 120 : 0))));
    return { cpu, latencies };
  });
}

// INP skips the single slowest interaction for every 50 on the page.
export function inpOf(latencies: number[]): number {
  const s = [...latencies].sort((a, b) => b - a);
  return s[Math.min(s.length - 1, Math.floor(latencies.length / 50))]!;
}

export const LAB_INP_MS = 100;

export const INP_VIEWS = [
  { how: "lab: one mid-range device, a few clicks", kind: "lab" },
  { how: "field: mean of every interaction", kind: "mean" },
  { how: "field: p75 of each visit's slowest interaction", kind: "max" },
  { how: "field: p75 of INP", kind: "inp" },
] as const;
export type InpView = (typeof INP_VIEWS)[number];

export function inpReport(visits: Visit[], v: InpView): number {
  if (v.kind === "lab") return LAB_INP_MS;
  if (v.kind === "mean") {
    const all = visits.flatMap((x) => x.latencies);
    return Math.round(all.reduce((a, b) => a + b, 0) / all.length);
  }
  const per = visits.map((x) => (v.kind === "max" ? Math.max(...x.latencies) : inpOf(x.latencies))).sort((a, b) => a - b);
  return per[Math.ceil(per.length * 0.75) - 1]!;
}

export const inpVerdict = (ms: number) => (ms <= 200 ? "good" : ms <= 500 ? "needs improvement" : "poor");

export type ElementTimingEvent = { type: "element-timing"; atMs: number; elementId: string; name: string };

export function attributeLcp(trace: { events: (TraceEvent | ElementTimingEvent)[] }) {
  const paints = trace.events.filter((e): e is TraceEvent => e.type !== "element-timing");
  const lcp = largestContentfulPaint({ events: paints });
  const timing = trace.events.find(
    (e): e is ElementTimingEvent => e.type === "element-timing" && e.elementId === lcp.elementId,
  );
  return { elementId: lcp.elementId, lcpMs: lcp.lcpMs, name: timing?.name ?? null, renderMs: timing?.atMs ?? null };
}

export function interactionToNextPaintFiltered(trace: { events: (TraceEvent & { exclude?: boolean })[] }): number {
  return interactionToNextPaint({ events: trace.events.filter((e) => !(e.type === "interaction" && e.exclude)) });
}
