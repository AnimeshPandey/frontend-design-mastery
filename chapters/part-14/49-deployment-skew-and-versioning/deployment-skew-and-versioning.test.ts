import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { HOUR, longestRemaining, MIN, openSessions, simulateDeploy, type Session } from "./deployment-skew-and-versioning.js";

const keep = (ms: number, pollEveryMs: number | null = null) => ({ name: "t", oldAssetsKeptMs: ms, oldApiKeptMs: ms, pollEveryMs });

describe("deploy skew", () => {
  it("ignores navigations before the deploy", () => {
    const s: Session = { start: -HOUR, end: -MIN, navigations: [{ at: -2 * MIN, needsNewChunk: true, callsChangedApi: true }] };
    expect(simulateDeploy([s], keep(0))).toMatchObject({ navigations: 0, failed: 0 });
  });

  it("a navigation fails only when what it needs is gone", () => {
    const s: Session = {
      start: 0,
      end: 3 * HOUR,
      navigations: [
        { at: 10 * MIN, needsNewChunk: true, callsChangedApi: false },
        { at: 2 * HOUR, needsNewChunk: false, callsChangedApi: false },
        { at: 2 * HOUR, needsNewChunk: false, callsChangedApi: true },
      ],
    };
    expect(simulateDeploy([s], keep(HOUR)).failed).toBe(1);
    expect(simulateDeploy([s], keep(0)).failed).toBe(2);
  });

  it("property: failures never rise as the window grows, and reach 0 at the longest session", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const sessions = openSessions(mulberry32(seed), 500, 4 * HOUR);
      let last = Infinity;
      for (const h of [0, 0.5, 1, 2, 3]) {
        const failed = simulateDeploy(sessions, keep(h * HOUR)).failed;
        expect(failed).toBeLessThanOrEqual(last);
        last = failed;
      }
      expect(simulateDeploy(sessions, keep(longestRemaining(sessions) + 1)).failed).toBe(0);
    }
  });

  it("property: polling more often than the window protects every session", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const sessions = openSessions(mulberry32(seed), 500);
      expect(simulateDeploy(sessions, keep(30 * MIN, 10 * MIN)).failed).toBe(0);
      expect(simulateDeploy(sessions, keep(5 * MIN, 10 * MIN)).failed).toBeGreaterThan(0);
    }
  });
});
