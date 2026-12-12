/**
 * React concurrent MODEL (no react package) — transition vs urgent; Suspense timing.
 */
import type { Rng } from "../../../lib/rng.js";
import type { Clock, FakeClock } from "../../../lib/clock.js";
import { realClock } from "../../../lib/clock.js";

export type Update = {
  id: string;
  kind: "urgent" | "transition";
  /** Fake render work ms. */
  workMs: number;
};

export type SchedulerModel = {
  schedule(update: Update): void;
  /** Advance clock and flush ready work; returns commit order. */
  flush(): string[];
  pending(): number;
  commits(): ReadonlyArray<string>;
};

export type SuspenseModel = {
  /** Start a resource that resolves after delayMs. */
  read(key: string, delayMs: number): "pending" | "ready";
  /** Whether fallback is showing. */
  showingFallback(): boolean;
  /** Ms the fallback was visible (after resolve + flush). */
  fallbackVisibleMs(): number;
  resolveAll(): void;
};

export function createScheduler(clock: Clock = realClock()): SchedulerModel {
  type Queued = Update & { enqueuedAt: number };
  const urgent: Queued[] = [];
  const transition: Queued[] = [];
  const commits: string[] = [];
  let busyUntil = 0;

  return {
    schedule(update) {
      const q: Queued = { ...update, enqueuedAt: clock.now() };
      if (update.kind === "urgent") urgent.push(q);
      else transition.push(q);
    },
    flush() {
      const order: string[] = [];
      const step = () => {
        // Urgent always preempts transition work.
        const next = urgent.shift() ?? transition.shift();
        if (!next) return false;
        const start = Math.max(clock.now(), busyUntil);
        busyUntil = start + next.workMs;
        // Model: advance to completion of this unit.
        const delta = busyUntil - clock.now();
        if (delta > 0 && "advance" in clock && typeof (clock as { advance?: (n: number) => void }).advance === "function") {
          (clock as { advance: (n: number) => void }).advance(delta);
        }
        commits.push(next.id);
        order.push(next.id);
        return true;
      };
      while (urgent.length + transition.length > 0) step();
      return order;
    },
    pending: () => urgent.length + transition.length,
    commits: () => commits,
  };
}

export function createSuspense(clock: Clock = realClock()): SuspenseModel {
  type Res = { readyAt: number; ready: boolean };
  const resources = new Map<string, Res>();
  let fallbackShownAt: number | null = null;
  let fallbackMs = 0;
  let showing = false;

  return {
    read(key, delayMs) {
      let r = resources.get(key);
      if (!r) {
        r = { readyAt: clock.now() + delayMs, ready: false };
        resources.set(key, r);
        if (!showing) {
          showing = true;
          fallbackShownAt = clock.now();
        }
        clock.setTimeout(() => {
          r!.ready = true;
          if (showing && fallbackShownAt !== null) {
            fallbackMs += clock.now() - fallbackShownAt;
            fallbackShownAt = null;
            showing = false;
          }
        }, delayMs);
      }
      if (r.ready) {
        showing = false;
        return "ready";
      }
      showing = true;
      if (fallbackShownAt === null) fallbackShownAt = clock.now();
      return "pending";
    },
    showingFallback: () => showing,
    fallbackVisibleMs: () => {
      if (showing && fallbackShownAt !== null) {
        return fallbackMs + (clock.now() - fallbackShownAt);
      }
      return fallbackMs;
    },
    resolveAll() {
      for (const r of resources.values()) {
        r.ready = true;
      }
      if (showing && fallbackShownAt !== null) {
        fallbackMs += clock.now() - fallbackShownAt;
        fallbackShownAt = null;
      }
      showing = false;
    },
  };
}

export const INPUT_MS = 2;
export const SLICE_MS = 5;
export type Word = number[];

// Keys about 180 ms apart, 3 to 9 per word, then a 1.5 s pause before the next word.
export function typing(rng: Rng, words: number): Word[] {
  const out: Word[] = [];
  let t = 0;
  for (let w = 0; w < words; w++) {
    const keys: number[] = [];
    for (let k = 3 + Math.floor(rng.next() * 7); k > 0; k--) keys.push(Math.round((t += 60 + -Math.log(1 - rng.next()) * 120)));
    out.push(keys);
    t += 1500;
  }
  return out;
}

export const FILTER_UPDATES = [
  { how: "setState on every key, 120 ms list render", kind: "sync", renderMs: 120 },
  { how: "debounce 300 ms, then a 120 ms render", kind: "debounce", renderMs: 120 },
  { how: "list update in startTransition, 120 ms render", kind: "transition", renderMs: 120 },
  { how: "startTransition with memoized rows, 30 ms render", kind: "transition", renderMs: 30 },
] as const;
export type FilterUpdate = (typeof FILTER_UPDATES)[number];

export function typingRun(words: Word[], u: FilterUpdate) {
  const R = u.renderMs;
  const delays: number[] = [];
  const results: number[] = [];
  let free = 0;
  let wasted = 0;
  let ts = -Infinity;
  let end = -Infinity;
  let prevLast = true;
  for (const keys of words) {
    keys.forEach((t, i) => {
      const last = i === keys.length - 1;
      if (u.kind === "sync") {
        const shown = Math.max(t, free) + R;
        delays.push(shown - t);
        free = shown;
        if (last) results.push(shown - t);
        else wasted += R;
        return;
      }
      let start = Math.max(t, free);
      if (u.kind === "transition" && t >= ts && t < end) {
        // The key waits for the current slice to end, and the unfinished render is thrown away.
        start = ts + Math.ceil((t - ts) / SLICE_MS) * SLICE_MS;
        wasted += start - ts;
      } else if (u.kind === "transition" && t >= end && !prevLast) wasted += R;
      free = start + INPUT_MS;
      delays.push(free - t);
      if (u.kind === "transition") {
        ts = free;
        end = free + R;
        prevLast = last;
        if (last) results.push(end - t);
        return;
      }
      const next = keys[i + 1];
      if (next === undefined || next >= t + 300) {
        const rs = Math.max(t + 300, free);
        free = rs + R;
        if (last) results.push(free - t);
        else wasted += R;
      }
    });
  }
  const p75 = (xs: number[]) => Math.round([...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.75)]!);
  const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  return { inputP75: p75(delays), resultsMs: mean(results), wastedS: Math.round(wasted / 100) / 10 };
}

export type Lane = "urgent" | "transition";

export function createTearingProbe() {
  const committed = new Map<string, unknown>();
  const pending = new Map<string, Map<Lane, unknown>>();
  return {
    write(key: string, value: unknown, lane: Lane) {
      const lanes = pending.get(key) ?? new Map<Lane, unknown>();
      lanes.set(lane, value);
      pending.set(key, lanes);
    },
    commit(key: string) {
      const lanes = pending.get(key);
      if (!lanes) return;
      committed.set(key, lanes.get("transition") ?? lanes.get("urgent"));
      pending.delete(key);
    },
    read: (key: string) => committed.get(key),
    torn(key: string): boolean {
      return new Set(pending.get(key)?.values() ?? []).size > 1;
    },
  };
}

export function measureSuspenseGraph(clock: FakeClock, mode: "sequential" | "parallel", durationsMs: number[]): number {
  const start = clock.now();
  if (mode === "sequential") for (const d of durationsMs) clock.advance(d);
  else clock.advance(Math.max(0, ...durationsMs));
  return clock.now() - start;
}
