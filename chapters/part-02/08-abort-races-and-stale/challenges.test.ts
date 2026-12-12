/**
 * Challenges for chapter 08.
 */
import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";
import { createFakeNetwork } from "../../../lib/fake-network.js";

describe("Challenge 1 — per-key inflight de-dupe", () => {
  it("shares one request for the same key", async () => {
    const clock = fakeClock();
    const net = createFakeNetwork({ clock, latencyMs: 100 });
    // @ts-expect-error challenge export
    const { DedupedFetcher } = await import("./abort-races-and-stale.js");
    const f = new DedupedFetcher(net);
    const a = f.get("/user/1");
    const b = f.get("/user/1");
    await settle(clock, Promise.all([a, b]), 500);
    expect(net.history()).toHaveLength(1);
  });
});

describe("Challenge 2 — retry only if not aborted", () => {
  it("skips retry when the signal aborted", async () => {
    const clock = fakeClock();
    const net = createFakeNetwork({ clock, latencyMs: 50 });
    net.setFailureRate(1);
    // @ts-expect-error challenge export
    const { fetchWithRetry } = await import("./abort-races-and-stale.js");
    const ac = new AbortController();
    const p = fetchWithRetry(net, "/x", { signal: ac.signal, retries: 3, clock });
    ac.abort();
    await expect(settle(clock, p, 200)).rejects.toThrow();
    expect(net.history().length).toBeLessThanOrEqual(1);
  });
});
