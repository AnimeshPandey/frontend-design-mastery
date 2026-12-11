/**
 * Worker pool model — job queue, transferables size, main-thread blocked ms.
 */
import type { Clock } from "../lib/clock.js";
import { realClock } from "../lib/clock.js";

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
