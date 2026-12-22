import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { INSTALLS, PUBLISHING, VERIFY, badVersions, canPublish, ecosystem, install, spread, updates, verify } from "./package-publishing-and-build-provenance.js";

describe("package publishing and build provenance", () => {
  it("lets a stolen credential publish only where the publishing setup allows it", () => {
    const m = (laptop: boolean, recentToken: boolean, github: boolean) => ({ packages: [0], installsPerDay: 1, laptop, recentToken, github });
    expect(PUBLISHING.map((p) => [canPublish(m(true, false, false), p), canPublish(m(true, true, false), p), canPublish(m(false, false, false), p), canPublish(m(true, false, true), p)])).toEqual([
      [true, true, true, true],
      [false, true, true, false],
      [false, false, true, false],
      [false, false, false, true],
      [false, false, false, false],
    ]);
  });

  it("counts CI runs, shipped versions and fix delays per install setup", () => {
    const bs = [
      { lifetime: 48, runtime: false, hadProvenance: false, merge: 10 },
      { lifetime: 30, runtime: true, hadProvenance: true, merge: 2 },
      { lifetime: 0.5, runtime: false, hadProvenance: false, merge: 1 },
    ];
    expect(INSTALLS.map((s) => install(bs, s, 2))).toEqual([
      { ciRuns: 100 + 1, shipped: 1, fixDelayDays: 0 },
      { ciRuns: 3 + 77, shipped: 1, fixDelayDays: 0 },
      { ciRuns: 3 + 29, shipped: 1, fixDelayDays: 2 },
      { ciRuns: 0, shipped: 1, fixDelayDays: 2 },
      { ciRuns: 0, shipped: 0, fixDelayDays: 2 },
      { ciRuns: 0, shipped: 0, fixDelayDays: 14 },
    ]);
  });

  it("property: tighter publishing never spreads the worm further, and a reviewed release stops it at the seeds", () => {
    for (let seed = 0; seed < 4; seed++) {
      const eco = ecosystem(mulberry32(seed), 1_500);
      const sp = PUBLISHING.map((p) => spread(eco, p, mulberry32(seed + 7)));
      expect(sp[0]!.maintainers).toBeGreaterThanOrEqual(sp[2]!.maintainers);
      expect(sp[1]!.maintainers).toBeGreaterThanOrEqual(sp[4]!.maintainers);
      expect(sp[4]!.packages).toBe(0);
      expect(sp[4]!.maintainers).toBeLessThanOrEqual(5);
      const ins = INSTALLS.map((s) => install(badVersions(mulberry32(seed), 200), s, 10));
      for (const r of ins.slice(3)) expect(r.ciRuns).toBe(0);
      expect(ins[4]!.shipped).toBeLessThanOrEqual(ins[3]!.shipped);
      expect(ins[5]!.shipped).toBeLessThanOrEqual(ins[4]!.shipped);
    }
  });
});

describe("provenance checks at install time", () => {
  it("counts the malicious versions each check installs and the legitimate updates it refuses", () => {
    const us = [
      { kind: "legitimate", hadProvenance: false, built: "none" },
      { kind: "legitimate", hadProvenance: true, built: "same" },
      { kind: "legitimate", hadProvenance: true, built: "other" },
      { kind: "token", hadProvenance: false, built: "none" },
      { kind: "token", hadProvenance: true, built: "none" },
      { kind: "attacker-ci", hadProvenance: false, built: "other" },
      { kind: "attacker-ci", hadProvenance: true, built: "other" },
      { kind: "own-workflow", hadProvenance: true, built: "same" },
    ] as const;
    expect(VERIFY.map((v) => verify([...us], v))).toEqual([
      { token: 2, attackerCi: 2, ownWorkflow: 1, refused: 0 },
      { token: 0, attackerCi: 2, ownWorkflow: 1, refused: 1 },
      { token: 1, attackerCi: 1, ownWorkflow: 1, refused: 1 },
      { token: 0, attackerCi: 1, ownWorkflow: 1, refused: 2 },
    ]);
  });

  it("builds attacks with the evidence their kind implies", () => {
    const us = updates(mulberry32(5), 200, 20);
    expect(us).toHaveLength(260);
    expect(us.filter((u) => u.kind === "token").every((u) => u.built === "none")).toBe(true);
    expect(us.filter((u) => u.kind === "attacker-ci").every((u) => u.built === "other")).toBe(true);
    expect(us.filter((u) => u.kind === "own-workflow").every((u) => u.hadProvenance && u.built === "same")).toBe(true);
    expect(us.filter((u) => u.kind === "legitimate" && !u.hadProvenance).every((u) => u.built === "none")).toBe(true);
  });
});
