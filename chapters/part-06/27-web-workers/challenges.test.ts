import { describe, expect, it } from "vitest";

describe("Challenge 1 — shared worker vs dedicated", () => {
  it("shares one worker across clients", async () => {
    // @ts-expect-error challenge
    const { createSharedWorkerHub } = await import("./web-workers.js");
    const hub = createSharedWorkerHub();
    const a = hub.connect("a");
    const b = hub.connect("b");
    expect(hub.workerCount()).toBe(1);
    expect(a.port).toBe(b.port);
  });
});

describe("Challenge 2 — cancel in-flight job", () => {
  it("cancel prevents completion", async () => {
    // @ts-expect-error challenge
    const { createCancellablePool } = await import("./web-workers.js");
    const { fakeClock, settle } = await import("../../../lib/clock.js");
    const clock = fakeClock(0);
    const pool = createCancellablePool({ size: 1, clock });
    const p = pool.enqueue({ id: "x", mainBlockedMs: 100, payloadBytes: 1 });
    pool.cancel("x");
    const r = await settle(clock, p, 500);
    expect(r.completed).toBe(false);
  });
});
