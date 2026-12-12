import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { addImport, allowed, blastRadius, clone, erode, instability, makeCodebase, modulesInCycles, violations, type Graph } from "./dependency-graph-health.js";

const mod = (id: number, rank: number, feature = -1) => ({ id, name: `m${id}`, rank, feature });
const tiny = (): Graph => ({ modules: [mod(0, 0), mod(1, 0), mod(2, 3, 0), mod(3, 3, 1)], imports: [[], [0], [1], [1]] });

describe("rules and metrics", () => {
  it("allows imports downward and within a layer, except across features", () => {
    const [a, b, f0, f1] = tiny().modules;
    expect([allowed(b!, a!), allowed(a!, b!), allowed(f0!, a!), allowed(a!, f0!), allowed(f0!, f1!), allowed(f0!, f0!)]).toEqual([true, true, true, false, false, false]);
  });

  it("rejects forbidden and cycle-creating imports only when checked", () => {
    const g = tiny();
    expect(addImport(g, 2, 3, "layers")).toBe("rejected");
    expect(addImport(g, 0, 1, "layers+cycles")).toBe("rejected");
    expect(addImport(g, 0, 1, "layers")).toBe("added");
    expect(addImport(g, 0, 1, "none")).toBe("exists");
    expect(modulesInCycles(g)).toBe(2);
    expect(addImport(g, 2, 3, "none")).toBe("added");
    expect(violations(g)).toBe(1);
  });

  it("measures blast radius and instability", () => {
    const g = tiny();
    expect(blastRadius(g)).toEqual([3, 2, 0, 0]);
    expect(instability(g)).toEqual([0, 1 / 3, 1, 1]);
  });

  it("starts clean", () => {
    const g = makeCodebase(mulberry32(1));
    expect([g.modules.length, violations(g), modulesInCycles(g)]).toEqual([104, 0, 0]);
  });

  it("property: with both checks no seed ever adds a violation or a cycle; with none most seeds do", () => {
    let eroded = 0;
    for (let seed = 0; seed < 20; seed++) {
      const base = makeCodebase(mulberry32(seed));
      const checked = clone(base);
      erode(checked, mulberry32(seed + 100), 20, 6, 0.15, "layers+cycles");
      if (violations(checked) || modulesInCycles(checked)) throw new Error(`seed ${seed}`);
      const loose = clone(base);
      erode(loose, mulberry32(seed + 100), 20, 6, 0.15, "none");
      if (violations(loose) > 0) eroded++;
    }
    expect(eroded).toBeGreaterThanOrEqual(15);
  });
});
