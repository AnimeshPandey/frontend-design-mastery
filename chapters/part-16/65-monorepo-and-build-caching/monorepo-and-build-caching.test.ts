import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { affected, apiAffected, criticalPath, dependents, fnv1a, makespan, makeWorkspace, randomCommit, type Pkg } from "./monorepo-and-build-caching.js";

const pkg = (id: number, seconds: number, ...deps: number[]): Pkg => ({ id, name: `p${id}`, deps, seconds });
const chain = [pkg(0, 10), pkg(1, 5, 0), pkg(2, 7, 0), pkg(3, 1, 1, 2)];

describe("workspace graph", () => {
  it("builds a layered DAG whose dependencies always have lower ids", () => {
    const ws = makeWorkspace(mulberry32(1));
    expect(ws).toHaveLength(60);
    expect(ws.slice(0, 10).every((p) => p.deps.length === 0)).toBe(true);
    expect(ws.every((p) => p.deps.every((d) => d < p.id))).toBe(true);
  });

  it("finds transitive dependents and direct dependents of an API change", () => {
    expect(dependents(chain)).toEqual([[1, 2], [3], [3], []]);
    expect([...affected(chain, [0])].sort()).toEqual([0, 1, 2, 3]);
    expect([...apiAffected(chain, [{ pkg: 0, api: false }])]).toEqual([0]);
    expect([...apiAffected(chain, [{ pkg: 0, api: true }])].sort()).toEqual([0, 1, 2]);
  });

  it("computes the critical path and an id-order schedule", () => {
    const all = new Set([0, 1, 2, 3]);
    expect(criticalPath(chain, all)).toBe(18);
    expect(criticalPath(chain, new Set([1, 3]))).toBe(6);
    expect(makespan(chain, all, 1)).toBe(23);
    expect(makespan(chain, all, 2)).toBe(18);
  });

  it("hashes strings stably", () => {
    expect(fnv1a("")).toBe("811c9dc5");
    expect(fnv1a("a")).not.toBe(fnv1a("b"));
  });

  it("property: API-keyed rebuilds ⊆ affected, and schedules respect both lower bounds", () => {
    for (let seed = 0; seed < 50; seed++) {
      const rng = mulberry32(seed);
      const ws = makeWorkspace(rng);
      const commit = randomCommit(rng, ws.length, 0.5);
      const aff = affected(ws, commit.map((c) => c.pkg));
      const api = apiAffected(ws, commit);
      const total = [...aff].reduce((s, id) => s + ws[id]!.seconds, 0);
      const m = makespan(ws, aff, 4);
      if (![...api].every((id) => aff.has(id)) || m < criticalPath(ws, aff) || m < total / 4 || m > total) throw new Error(`seed ${seed}`);
    }
  });
});
