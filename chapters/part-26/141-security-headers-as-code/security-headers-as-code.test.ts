import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, ROLLOUTS, SOURCES, checks, coverage, mistakes, pages, rollout, routes, type Route } from "./security-headers-as-code.js";

describe("security headers as code", () => {
  it("opens a gap where a layer misses a route type or a change breaks it, and closes it at the audit or the next scan", () => {
    const r: Route = { type: "static", start: 0.45, changes: [{ day: 100, draw: 0.003 }] };
    expect(SOURCES.map((s) => coverage([r], s))).toEqual([
      { gapDays: 265, openAtEnd: 1 },
      { gapDays: 365, openAtEnd: 1 },
      { gapDays: 265, openAtEnd: 1 },
      { gapDays: 1, openAtEnd: 0 },
    ]);
  });

  it("catches each mistake only with the check that can see it", () => {
    const ms = [
      { kind: "cached nonce" as const, eye: false, day: 300 },
      { kind: "directive typo" as const, eye: false, day: 0 },
      { kind: "stripped by a proxy" as const, eye: true, day: 5 },
    ];
    expect(CHECKS.map((c) => checks(ms, c))).toEqual([
      { shipped: 2, daysLive: 430 },
      { shipped: 1, daysLive: 65 },
      { shipped: 1, daysLive: 65 },
      { shipped: 1, daysLive: 1 },
    ]);
  });

  it("trades broken page views against reports and days of report-only", () => {
    const p = [{ views: 100, rate: 0.01 }];
    expect(rollout(p, ROLLOUTS[0])).toEqual({ broken: 3, reports: 0, days: 0 });
    expect(rollout(p, ROLLOUTS[1])).toEqual({ broken: 0, reports: 8, days: 2 });
    expect(rollout(p, ROLLOUTS[3])).toEqual({ broken: 0, reports: 13, days: 11 });
    expect(rollout([{ views: 100, rate: 0 }], ROLLOUTS[3])).toEqual({ broken: 0, reports: 1, days: 7 });
  });

  it("property: a compiled policy never leaves more gaps, more checks never ship more, and longer report-only never breaks more", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rs = routes(mulberry32(seed), 200, 150);
      const c = SOURCES.map((s) => coverage(rs, s).gapDays);
      expect(c[2]).toBeLessThanOrEqual(Math.min(c[0]!, c[1]!));
      expect(c[3]).toBeLessThanOrEqual(c[2]!);
      const k = CHECKS.map((x) => checks(mistakes(mulberry32(seed), 40), x));
      for (let i = 1; i < k.length; i++) {
        expect(k[i]!.shipped).toBeLessThanOrEqual(k[i - 1]!.shipped);
        expect(k[i]!.daysLive).toBeLessThanOrEqual(k[i - 1]!.daysLive);
      }
      const ro = ROLLOUTS.map((x) => rollout(pages(mulberry32(seed), 100), x));
      expect(ro[1]!.broken).toBeLessThanOrEqual(ro[0]!.broken);
      expect(ro[2]!.broken).toBeLessThanOrEqual(ro[1]!.broken);
      expect(ro[3]!.reports).toBeLessThan(ro[2]!.reports);
    }
  });
});
