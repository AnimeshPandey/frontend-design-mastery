/**
 * Worker pool model — job queue, transferables size, main-thread blocked ms.
 */
import type { Rng } from "../../../lib/rng.js";
import type { Clock } from "../../../lib/clock.js";
import { realClock } from "../../../lib/clock.js";

export type Job = {
  id: string;
  /** Simulated CPU work cost on main thread if run locally. */
  mainBlockedMs: number;
  /** Bytes that would be structured-cloned / transferred. */
  payloadBytes: number;
  transfer?: boolean;
};

export type JobResult = {
  id: string;
  completed: boolean;
  mainBlockedMs: number;
  usedWorker: boolean;
};

export type WorkerPool = {
  enqueue(job: Job): Promise<JobResult>;
  runOnMain(job: Job): Promise<JobResult>;
  pending(): number;
  completedCount(): number;
  totalMainBlockedMs(): number;
  poolSize(): number;
};

export function createWorkerPool(opts: {
  size: number;
  clock?: Clock;
  /** Overhead of postMessage round-trip (fake). */
  postMessageMs?: number;
}): WorkerPool {
  const clock = opts.clock ?? realClock();
  const postMessageMs = opts.postMessageMs ?? 2;
  const size = Math.max(1, opts.size);
  let busy = 0;
  const queue: Array<{
    job: Job;
    resolve: (r: JobResult) => void;
  }> = [];
  let completed = 0;
  let totalMainBlocked = 0;

  const pump = () => {
    while (busy < size && queue.length > 0) {
      const next = queue.shift()!;
      busy++;
      const { job, resolve } = next;
      // Worker path: main only pays postMessage overhead, not job.mainBlockedMs.
      const delay = postMessageMs;
      clock.setTimeout(() => {
        busy--;
        completed++;
        totalMainBlocked += delay;
        resolve({
          id: job.id,
          completed: true,
          mainBlockedMs: delay,
          usedWorker: true,
        });
        pump();
      }, delay);
    }
  };

  return {
    poolSize: () => size,
    pending: () => queue.length + busy,
    completedCount: () => completed,
    totalMainBlockedMs: () => totalMainBlocked,
    enqueue(job) {
      return new Promise<JobResult>((resolve) => {
        queue.push({ job, resolve });
        pump();
      });
    },
    runOnMain(job) {
      return new Promise<JobResult>((resolve) => {
        clock.setTimeout(() => {
          completed++;
          totalMainBlocked += job.mainBlockedMs;
          resolve({
            id: job.id,
            completed: true,
            mainBlockedMs: job.mainBlockedMs,
            usedWorker: false,
          });
        }, job.mainBlockedMs);
      });
    },
  };
}

export const DATA_MB = 20;
export const SCAN_MS_PER_MB = 20;
export const CLONE_MS_PER_MB = 10;
export const VISIBLE_MB = 0.01;

// Each keystroke narrows the match: about half the rows for one letter, half again for each letter after.
export function keystrokeShares(rng: Rng, words: number): number[] {
  const out: number[] = [];
  for (let w = 0; w < words; w++) {
    const len = 3 + Math.floor(rng.next() * 6);
    for (let k = 1; k <= len; k++) out.push(Math.min(1, 0.5 ** k * (0.5 + rng.next())));
  }
  return out;
}

export const FILTER_PLANS = [
  { how: "filter on the main thread", kind: "main" },
  { how: "worker, dataset cloned with every query", kind: "cloneAll" },
  { how: "dataset kept in the worker, matching rows cloned back", kind: "rows" },
  { how: "dataset kept in the worker, only the visible rows sent back", kind: "visible" },
] as const;
export type FilterPlan = (typeof FILTER_PLANS)[number];

export function filterCost(share: number, p: FilterPlan) {
  const clone = (mb: number) => mb * CLONE_MS_PER_MB;
  const scan = DATA_MB * SCAN_MS_PER_MB;
  const back = p.kind === "visible" ? Math.min(share * DATA_MB, VISIBLE_MB) : share * DATA_MB;
  if (p.kind === "main") return { blockedMs: scan, resultMs: scan };
  const send = p.kind === "cloneAll" ? clone(DATA_MB) : 0;
  return { blockedMs: send + clone(back), resultMs: 2 * send + scan + 2 * clone(back) };
}

export function filterRun(shares: number[], p: FilterPlan) {
  const c = shares.map((s) => filterCost(s, p));
  const mean = (xs: number[]) => Math.round((10 * xs.reduce((a, b) => a + b, 0)) / xs.length) / 10;
  return {
    blockedMs: mean(c.map((x) => x.blockedMs)),
    longTasks: c.filter((x) => x.blockedMs > 50).length,
    resultMs: mean(c.map((x) => x.resultMs)),
  };
}

export function createSharedWorkerHub() {
  let port: { id: string; clients: Set<string> } | null = null;
  let workers = 0;
  return {
    connect(clientId: string) {
      if (!port) {
        port = { id: "shared-worker-port", clients: new Set() };
        workers++;
      }
      port.clients.add(clientId);
      return { clientId, port };
    },
    disconnect(clientId: string) {
      port?.clients.delete(clientId);
      if (port && port.clients.size === 0) {
        port = null;
        workers--;
      }
    },
    workerCount: () => workers,
  };
}

export function createCancellablePool(opts: { size: number; clock?: Clock }) {
  const clock = opts.clock ?? realClock();
  const size = Math.max(1, opts.size);
  const queue: { job: Job; resolve: (r: JobResult) => void }[] = [];
  const running = new Map<string, { timer: number; resolve: (r: JobResult) => void }>();
  const done = (id: string, completed: boolean, resolve: (r: JobResult) => void) =>
    resolve({ id, completed, mainBlockedMs: 0, usedWorker: true });
  const pump = () => {
    while (running.size < size && queue.length > 0) {
      const { job, resolve } = queue.shift()!;
      const timer = clock.setTimeout(() => {
        running.delete(job.id);
        done(job.id, true, resolve);
        pump();
      }, job.mainBlockedMs);
      running.set(job.id, { timer, resolve });
    }
  };
  return {
    enqueue(job: Job): Promise<JobResult> {
      return new Promise<JobResult>((resolve) => {
        queue.push({ job, resolve });
        pump();
      });
    },
    cancel(id: string): boolean {
      const r = running.get(id);
      if (r) {
        clock.clearTimeout(r.timer);
        running.delete(id);
        done(id, false, r.resolve);
        pump();
        return true;
      }
      const i = queue.findIndex((q) => q.job.id === id);
      if (i < 0) return false;
      done(id, false, queue.splice(i, 1)[0]!.resolve);
      return true;
    },
    pending: () => queue.length + running.size,
  };
}
