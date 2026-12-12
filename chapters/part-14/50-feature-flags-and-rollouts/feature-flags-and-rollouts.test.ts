import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { assignmentReport, bucket, fnv1a, inRollout, rollout, variant } from "./feature-flags-and-rollouts.js";

const users = Array.from({ length: 20_000 }, (_, i) => `u${i}`);

describe("stable bucketing", () => {
  it("hashes deterministically and differs per flag", () => {
    expect(fnv1a("abc")).toBe(fnv1a("abc"));
    expect(bucket("a", "u1")).toBe(bucket("a", "u1"));
    const moved = users.slice(0, 200).filter((u) => bucket("flag-a", u) !== bucket("flag-b", u)).length;
    expect(moved).toBeGreaterThan(190);
  });

  it("property: raising a rollout percentage never removes a user", () => {
    for (const flag of ["a", "b", "c", "d"]) {
      for (const u of users.slice(0, 5_000)) {
        let wasIn = false;
        for (const p of [1, 5, 10, 25, 50, 100]) {
          const now = inRollout(flag, u, p);
          if (wasIn && !now) throw new Error(`${u} left ${flag} at ${p}%`);
          wasIn = now;
        }
      }
    }
  });

  it("property: arms land within 1 point of their weights for any flag key", () => {
    const rng = mulberry32(3);
    for (let i = 0; i < 10; i++) {
      const w = rng.int(10, 80);
      const r = assignmentReport(users, `flag-${i}`, [{ name: "a", weight: w }, { name: "b", weight: 100 - w }], 1, rng);
      for (const s of r.shares) expect(Math.abs(s.actual - s.target)).toBeLessThan(1);
    }
  });

  it("zero weight arms never receive users", () => {
    expect(users.slice(0, 1000).some((u) => variant("f", u, [{ name: "a", weight: 0 }, { name: "b", weight: 1 }]) === "a")).toBe(false);
  });
});

describe("gated rollout", () => {
  const ramp = { stages: [1, 10, 50, 100], usersPerStageCheck: 100, baselineErrorRate: 0.005, gate: 0.01 };

  it("property: a bad build halts at the first stage; a healthy one completes", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const bad = rollout(users, `build-${seed}`, ramp, 0.05, mulberry32(seed));
      expect(bad.haltedAt).toBe(1);
      expect(bad.exposed).toBeLessThan(users.length * 0.02);
      expect(rollout(users, `build-${seed}`, ramp, 0.004, mulberry32(seed)).haltedAt).toBeNull();
    }
  });
});
