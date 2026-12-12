import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { MODULES, SHARED, byLayer, cluster, crossTeam, history, ownershipFromClusters, viaReleases } from "./team-topology-and-ownership.js";

describe("history and ownership", () => {
  it("only touches known modules, and one team owning everything never crosses teams", () => {
    const prs = history(mulberry32(1), 500);
    expect(prs.every((p) => p.modules.length >= 1 && p.modules.every((m) => MODULES.includes(m)))).toBe(true);
    const one = Object.fromEntries(MODULES.map((m) => [m, "everyone"]));
    expect(crossTeam(prs, one)).toEqual({ share: 0, meanTeams: 1, leadDays: 1 });
    expect(new Set(Object.values(byLayer)).size).toBe(4);
  });

  it("property: clusters partition the modules, each covers one product area, and beat ownership by layer", () => {
    for (let seed = 0; seed < 5; seed++) {
      const prs = history(mulberry32(seed), 2_000);
      const groups = cluster(prs, MODULES, 0.08);
      expect(groups.flat().sort()).toEqual([...MODULES].sort());
      for (const g of groups.filter((x) => x.length > 1)) expect(new Set(g.map((m) => m.split("/")[0])).size).toBe(1);
      expect(groups.filter((g) => g.length === 1).flat().sort()).toEqual([...SHARED].sort());
      const own = ownershipFromClusters(groups);
      expect(crossTeam(prs, own).share).toBeLessThan(crossTeam(prs, byLayer).share);
      expect(crossTeam(viaReleases(prs), own).share).toBeLessThanOrEqual(crossTeam(prs, own).share);
    }
    expect(cluster(history(mulberry32(9), 300), MODULES, 1)).toHaveLength(MODULES.length);
  });
});
