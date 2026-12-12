import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";
import { createFakeNetwork } from "../../../lib/fake-network.js";
import { LatestOnlyFetcher, SEARCHES, searchRun } from "./abort-races-and-stale.js";

describe("LatestOnlyFetcher", () => {
  it("ignores stale responses after a newer query", async () => {
    const clock = fakeClock();
    const net = createFakeNetwork({ clock, latencyMs: 100 });
    const f = new LatestOnlyFetcher(net);
    const p1 = f.search("old", 200);
    clock.advance(10);
    const p2 = f.search("new", 50);
    await settle(clock, Promise.all([p1, p2]), 1000);
    expect(f.getView()?.query).toBe("new");
  });

  it("getView never shows a non-current generation (property)", async () => {
    const clock = fakeClock();
    const net = createFakeNetwork({ clock, latencyMs: 40 });
    const f = new LatestOnlyFetcher(net);
    const queries = ["a", "ab", "abc", "abcd"];
    const pending = queries.map((q, i) => {
      clock.advance(5);
      return f.search(q, 30 + (queries.length - i) * 20);
    });
    await settle(clock, Promise.all(pending), 2000);
    const view = f.getView();
    expect(view).not.toBeNull();
    expect(view!.generation).toBe(f.currentGeneration());
    expect(view!.query).toBe(queries[queries.length - 1]);
  });

  it("abort clears inFlight", async () => {
    const clock = fakeClock();
    const net = createFakeNetwork({ clock, latencyMs: 500 });
    const f = new LatestOnlyFetcher(net);
    const p = f.search("x");
    expect(f.inFlight()).toBe(1);
    f.abort();
    await settle(clock, p, 50);
    expect(f.inFlight()).toBe(0);
    expect(net.inFlight()).toBe(0);
  });
});

describe("searchRun", () => {
  it("shows a slow older response, ignores it, stops downloading it, or never sends it", () => {
    const ts = [{ keys: [0, 100], latency: [300, 50] }];
    expect(SEARCHES.map((x) => searchRun(ts, x))).toEqual([
      { stale: 1, wrongEnd: 1, serverRuns: 2, downloads: 2 },
      { stale: 0, wrongEnd: 0, serverRuns: 2, downloads: 2 },
      { stale: 0, wrongEnd: 0, serverRuns: 2, downloads: 1 },
      { stale: 0, wrongEnd: 0, serverRuns: 1, downloads: 1 },
    ]);
  });
});
