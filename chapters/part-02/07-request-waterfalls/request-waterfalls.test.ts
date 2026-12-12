import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";
import { createFakeNetwork } from "../../../lib/fake-network.js";
import {
  fetchDag,
  fetchParallel,
  fetchSequential,
  networkFetch,
  pageReady,
  PLANS,
  setNow,
} from "./request-waterfalls.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("request waterfalls", () => {
  it("sequential issues one request after another (3 history entries)", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 50 });
    await settle(
      clock,
      fetchSequential(["/a", "/b", "/c"], networkFetch(net)),
      5000,
    );
    expect(net.history()).toHaveLength(3);
    expect(net.inFlight()).toBe(0);
  });

  it("parallel overlaps requests (peak in-flight reaches 3)", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 50 });
    let peak = 0;
    const fetchImpl = (url: string) => {
      const p = networkFetch(net)(url);
      peak = Math.max(peak, net.inFlight());
      return p;
    };
    await settle(clock, fetchParallel(["/a", "/b", "/c"], fetchImpl), 5000);
    expect(peak).toBe(3);
  });

  it("DAG runs dependents only after deps finish", async () => {
    const clock = fakeClock();
    setNow(() => clock.now());
    const net = createFakeNetwork({ clock, latencyMs: 100 });
    const order: string[] = [];
    const fetchImpl = async (url: string) => {
      order.push(url);
      return networkFetch(net)(url);
    };
    await settle(
      clock,
      fetchDag(
        {
          a: { url: "/a", deps: [] },
          b: { url: "/b", deps: ["a"] },
          c: { url: "/c", deps: ["a"] },
        },
        fetchImpl,
      ),
      5000,
    );
    expect(order[0]).toBe("/a");
    expect(order.slice(1).sort()).toEqual(["/b", "/c"]);
  });
});

describe("property: elapsed time follows the dependency graph", () => {
  it("sequential is the sum, parallel the maximum, a DAG its longest path", async () => {
    for (let seed = 0; seed < 25; seed++) {
      const rng = mulberry32(seed);
      const n = rng.int(2, 6);
      const ids = Array.from({ length: n }, (_, i) => `n${i}`);
      const latency = Object.fromEntries(ids.map((id) => [`/${id}`, rng.int(5, 60)]));
      const nodes = Object.fromEntries(ids.map((id, i) => [id, { url: `/${id}`, deps: ids.slice(0, i).filter(() => rng.next() < 0.4) }]));
      const finish: Record<string, number> = {};
      for (const id of ids) finish[id] = Math.max(0, ...nodes[id]!.deps.map((d) => finish[d]!)) + latency[`/${id}`]!;
      const timed = async <T>(work: (f: (u: string) => Promise<unknown>) => Promise<T>) => {
        const clock = fakeClock();
        setNow(() => clock.now());
        const f = (u: string) => new Promise<unknown>((r) => clock.setTimeout(() => r(u), latency[u]!));
        return settle(clock, work(f), 10_000);
      };
      const urls = ids.map((id) => `/${id}`);
      const sum = urls.reduce((a, u) => a + latency[u]!, 0);
      const seq = await timed((f) => fetchSequential(urls, f));
      const par = await timed((f) => fetchParallel(urls, f));
      const dag = await timed((f) => fetchDag(nodes, f));
      const longest = Math.max(...Object.values(finish));
      expect(seq.elapsedMs).toBeGreaterThanOrEqual(sum);
      expect(seq.elapsedMs).toBeLessThanOrEqual(sum + 3 * n);
      expect(par.elapsedMs).toBeGreaterThanOrEqual(Math.max(...Object.values(latency)));
      expect(par.elapsedMs).toBeLessThanOrEqual(Math.max(...Object.values(latency)) + 3);
      expect(dag.elapsedMs).toBeGreaterThanOrEqual(longest);
      expect(dag.elapsedMs).toBeLessThanOrEqual(longest + 3 * n);
      expect(Object.keys(dag.results).sort()).toEqual([...ids].sort());
    }
  });
});

describe("pageReady", () => {
  it("adds the data chain after the code, overlaps it, shortens it, or moves it into the data center", () => {
    expect(PLANS.map((p) => pageReady(p, 100))).toEqual([
      { readyMs: 820, roundTrips: 4 },
      { readyMs: 520, roundTrips: 4 },
      { readyMs: 300, roundTrips: 2 },
      { readyMs: 300, roundTrips: 1 },
    ]);
  });
});
