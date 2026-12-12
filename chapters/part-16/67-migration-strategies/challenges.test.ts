import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

type Task = { id: number; cost: number; traffic: number; deps: number[] };

describe("Challenge 1 — dependency-ordered plan", () => {
  it("moves shared pieces before the routes that need them, within capacity, busiest value first", async () => {
    // @ts-expect-error challenge
    const { orderedPlan } = await import("./migration-strategies.js");
    const tasks: Task[] = [
      { id: 0, cost: 3, traffic: 0, deps: [] },
      { id: 1, cost: 2, traffic: 0.6, deps: [0] },
      { id: 2, cost: 3, traffic: 0.1, deps: [] },
      { id: 3, cost: 3, traffic: 0.3, deps: [] },
    ];
    expect(orderedPlan(tasks, 5)).toEqual([1, 1, 3, 2]);
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      const shared = Array.from({ length: 10 }, (_, id) => ({ id, cost: rng.int(2, 8), traffic: 0, deps: [] as number[] }));
      const routes = Array.from({ length: 60 }, (_, i) => ({ id: 10 + i, cost: rng.int(1, 5), traffic: rng.next(), deps: [rng.int(0, 9), rng.int(0, 9)] }));
      const all: Task[] = [...shared, ...routes];
      const plan = orderedPlan(all, 20) as number[];
      const load = new Map<number, number>();
      for (const t of all) {
        for (const d of t.deps) expect(plan[d]).toBeLessThanOrEqual(plan[t.id]!);
        load.set(plan[t.id]!, (load.get(plan[t.id]!) ?? 0) + t.cost);
      }
      expect(Math.max(...load.values())).toBeLessThanOrEqual(20);
      const value = (p: number[]) => all.reduce((s, t) => s + t.traffic * (20 - p[t.id]!), 0);
      const naive: number[] = [];
      let sprint = 1;
      let used = 0;
      for (const t of all) {
        if (used + t.cost > 20) [sprint, used] = [sprint + 1, 0];
        naive[t.id] = sprint;
        used += t.cost;
      }
      expect(value(plan)).toBeGreaterThan(value(naive));
    }
  });
});

describe("Challenge 2 — traffic ramp with automatic rollback", () => {
  it("advances healthy routes to 100% and rolls a regression back during its first stage", async () => {
    // @ts-expect-error challenge
    const { createRamp } = await import("./migration-strategies.js");
    const opts = { stages: [1, 5, 25, 100], minRequests: 400, maxErrorRate: 0.02 };
    const run = (errorRate: number, seed: number) => {
      const ramp = createRamp(opts);
      const rng = mulberry32(seed);
      let served = 0;
      while (ramp.state() === "ramping" && served < 10_000) {
        ramp.record(rng.next() >= errorRate);
        served++;
      }
      return { state: ramp.state(), share: ramp.share(), served };
    };
    for (let seed = 0; seed < 20; seed++) {
      expect(run(0.005, seed)).toEqual({ state: "done", share: 100, served: 1_600 });
      expect(run(0.06, seed)).toEqual({ state: "rolled back", share: 0, served: 400 });
    }
    const ramp = createRamp(opts);
    expect(ramp.share()).toBe(1);
    for (let i = 0; i < 400; i++) ramp.record(i % 50 !== 0);
    expect([ramp.state(), ramp.share()]).toEqual(["ramping", 5]);
  });
});
