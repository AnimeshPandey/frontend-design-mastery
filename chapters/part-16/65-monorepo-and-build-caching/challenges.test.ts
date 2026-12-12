import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { affected, apiAffected, criticalPath, makespan, makeWorkspace, randomCommit, type Pkg } from "./monorepo-and-build-caching.js";

describe("Challenge 1 — Merkle task keys", () => {
  it("changes exactly the keys of the changed package and what its hash reaches", async () => {
    // @ts-expect-error challenge
    const { taskKeys } = await import("./monorepo-and-build-caching.js");
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      const ws = makeWorkspace(rng);
      const src = ws.map((p) => `src-${p.id}`);
      const api = ws.map((p) => `api-${p.id}`);
      const commit = randomCommit(rng, ws.length, 0.5);
      const src2 = src.map((s, i) => (commit.some((c) => c.pkg === i) ? `${s}'` : s));
      const api2 = api.map((s, i) => (commit.some((c) => c.pkg === i && c.api) ? `${s}'` : s));
      const diff = (a: string[], b: string[]) => new Set(a.flatMap((k, i) => (k === b[i] ? [] : [i])));
      expect(diff(taskKeys(ws, src), taskKeys(ws, src2))).toEqual(affected(ws, commit.map((c) => c.pkg)));
      expect(diff(taskKeys(ws, src, api), taskKeys(ws, src2, api2))).toEqual(apiAffected(ws, commit));
    }
  });
});

describe("Challenge 2 — critical-path-first scheduling", () => {
  it("starts the ready task with the longest path to the end, and stays within Graham's bound", async () => {
    // @ts-expect-error challenge
    const { schedule } = await import("./monorepo-and-build-caching.js");
    const pkg = (id: number, seconds: number, ...deps: number[]): Pkg => ({ id, name: `p${id}`, deps, seconds });
    const small = [pkg(0, 3), pkg(1, 3), pkg(2, 4), pkg(3, 4, 2)];
    const all = new Set([0, 1, 2, 3]);
    expect(makespan(small, all, 2)).toBe(11);
    expect(schedule(small, all, 2)).toBe(8);
    for (let seed = 0; seed < 30; seed++) {
      const ws = makeWorkspace(mulberry32(seed));
      const set = new Set(ws.map((p) => p.id));
      const total = ws.reduce((s, p) => s + p.seconds, 0);
      const t = schedule(ws, set, 8);
      expect(t).toBeGreaterThanOrEqual(Math.max(criticalPath(ws, set), total / 8));
      expect(t).toBeLessThanOrEqual(criticalPath(ws, set) + total / 8);
    }
  });
});
