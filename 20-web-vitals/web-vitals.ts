/**
 * Synthetic-trace models for LCP, INP, and CLS.
 */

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
