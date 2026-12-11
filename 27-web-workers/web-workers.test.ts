import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../lib/clock.js";
import { createWorkerPool } from "./web-workers.js";
import { mulberry32 } from "../lib/rng.js";

describe("WorkerPool", () => {
  it("completes jobs exactly once and caps concurrency", async () => {
    const clock = fakeClock(0);
    const pool = createWorkerPool({ size: 2, clock, postMessageMs: 5 });
    const jobs = [1, 2, 3, 4].map((i) =>
      pool.enqueue({ id: String(i), mainBlockedMs: 100, payloadBytes: 10 }),
    );
    await settle(clock, Promise.all(jobs), 1000);
    expect(pool.completedCount()).toBe(4);
    expect(pool.poolSize()).toBe(2);
  });

  it("main path blocks more than worker path", async () => {
    const c1 = fakeClock(0);
    const main = createWorkerPool({ size: 1, clock: c1 });
    await settle(
      c1,
      main.runOnMain({ id: "m", mainBlockedMs: 100, payloadBytes: 1 }),
      500,
    );
    const c2 = fakeClock(0);
    const wp = createWorkerPool({ size: 1, clock: c2, postMessageMs: 2 });
    await settle(
      c2,
      wp.enqueue({ id: "w", mainBlockedMs: 100, payloadBytes: 1 }),
      500,
    );
    expect(main.totalMainBlockedMs()).toBeGreaterThan(wp.totalMainBlockedMs());
  });
});

describe("property: a pool of N workers", () => {
  it("finishes n jobs in ceil(n / N) message round trips and charges the main thread only the messages", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const clock = fakeClock();
      const size = rng.int(1, 6);
      const post = rng.int(1, 5);
      const pool = createWorkerPool({ size, clock, postMessageMs: post });
      const jobs = Array.from({ length: rng.int(1, 30) }, (_, i) => ({ id: `j${i}`, mainBlockedMs: rng.int(10, 500), payloadBytes: rng.int(0, 1e6) }));
      for (const j of jobs) void pool.enqueue(j);
      expect(pool.pending()).toBe(jobs.length);
      clock.runAll();
      expect(clock.now()).toBe(Math.ceil(jobs.length / size) * post);
      expect(pool.completedCount()).toBe(jobs.length);
      expect(pool.totalMainBlockedMs()).toBe(jobs.length * post);
      expect(pool.pending()).toBe(0);
    }
  });
});
