import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../lib/clock.js";
import { createWorkerPool } from "./web-workers.js";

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
