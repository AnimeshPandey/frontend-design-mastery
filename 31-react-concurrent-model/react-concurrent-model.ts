/**
 * React concurrent MODEL (no react package) — transition vs urgent; Suspense timing.
 */
import type { Clock, FakeClock } from "../lib/clock.js";
import { realClock } from "../lib/clock.js";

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
