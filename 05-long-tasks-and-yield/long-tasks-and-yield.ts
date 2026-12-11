/**
 * Process work in one long task vs chunked slices that yield to the event loop.
 */
import type { Clock } from "../lib/clock.js";
import { realClock } from "../lib/clock.js";

export type ProcessAllResult<R> = {
  results: R[];
  yields: number;
  /** Single span covering the whole synchronous run (fake clock ms). */
  taskSpansMs: number[];
};

export type ProcessChunkedResult<R> = {
  results: R[];
  yields: number;
  taskSpansMs: number[];
};

/** Run every item in one synchronous stretch — zero yield opportunities. */
export function processAll<T, R>(
  items: readonly T[],
  fn: (item: T, index: number) => R,
  clock: Clock = realClock(),
  /** Simulated cost per item in fake-clock ms (default 1). */
  costMsPerItem = 1,
): ProcessAllResult<R> {
  const start = clock.now();
  const results: R[] = [];
  for (let i = 0; i < items.length; i++) {
    results.push(fn(items[i]!, i));
    // Advance fake clocks so demos can attribute wall time to the long task.
    if ("advance" in clock && typeof (clock as { advance?: (n: number) => void }).advance === "function") {
      (clock as { advance: (n: number) => void }).advance(costMsPerItem);
    }
  }
  const elapsed = clock.now() - start;
  return { results, yields: 0, taskSpansMs: items.length === 0 ? [] : [elapsed] };
}

export type YieldFn = () => Promise<void>;

/**
 * Process items in budget-sized chunks, awaiting `yieldFn` between chunks.
 * Each item is visited exactly once.
 */
export async function processChunked<T, R>(
  items: readonly T[],
  fn: (item: T, index: number) => R,
  budgetMs: number,
  clock: Clock,
  yieldFn: YieldFn,
  costMsPerItem = 1,
): Promise<ProcessChunkedResult<R>> {
  if (budgetMs <= 0) throw new Error(`budgetMs must be > 0, got ${budgetMs}`);
  const results: R[] = new Array(items.length);
  const taskSpansMs: number[] = [];
  let yields = 0;
  let i = 0;

  const advance =
    "advance" in clock && typeof (clock as { advance?: (n: number) => void }).advance === "function"
      ? (ms: number) => (clock as { advance: (n: number) => void }).advance(ms)
      : (_ms: number) => {};

  while (i < items.length) {
    const chunkStart = clock.now();
    let used = 0;
    while (i < items.length && used + costMsPerItem <= budgetMs) {
      results[i] = fn(items[i]!, i);
      advance(costMsPerItem);
      used += costMsPerItem;
      i++;
    }
    // If a single item exceeds budget, still process it (must visit exactly once).
    if (i < items.length && used === 0) {
      results[i] = fn(items[i]!, i);
      advance(costMsPerItem);
      used += costMsPerItem;
      i++;
    }
    taskSpansMs.push(clock.now() - chunkStart);
    if (i < items.length) {
      yields++;
      await yieldFn();
    }
  }

  return { results, yields, taskSpansMs };
}

/** Default yield: schedule a macrotask via the injectable clock. */
export function clockYield(clock: Clock): YieldFn {
  return () =>
    new Promise<void>((resolve) => {
      clock.setTimeout(() => resolve(), 0);
    });
}

/** Models scheduler.yield(): the continuation resumes ahead of other queued tasks. */
export function processWithSchedulerYield<T, R>(
  items: readonly T[],
  fn: (item: T, index: number) => R,
  budgetMs: number,
  clock: Clock,
): Promise<ProcessChunkedResult<R>> {
  return processChunked(items, fn, budgetMs, clock, clockYield(clock));
}

export class PriorityChunkQueue {
  private chunks: { name: string; priority: number; seq: number; run: () => void }[] = [];
  private seq = 0;

  enqueue(name: string, priority: number, run: () => void): void {
    this.chunks.push({ name, priority, seq: this.seq++, run });
  }

  runNext(): string | undefined {
    if (this.chunks.length === 0) return undefined;
    this.chunks.sort((a, b) => b.priority - a.priority || a.seq - b.seq);
    const next = this.chunks.shift()!;
    next.run();
    return next.name;
  }

  get size(): number {
    return this.chunks.length;
  }
}
