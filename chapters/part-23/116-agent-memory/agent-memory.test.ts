import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { FRESH, SCOPE, WRITE, fresh, recalls, scope, users, write, type Memory, type User } from "./agent-memory.js";

const mem = (over: Partial<Memory>): Memory => ({ kind: "fact", project: 0, classedAsPreference: false, ...over });

describe("agent memory", () => {
  it("shows another project's facts only when memory is per user, and preferences everywhere except per project", () => {
    const u: User = { projects: 2, rivals: [0, 1], memories: [mem({ project: 1 }), mem({ kind: "preference", project: 1, classedAsPreference: true })], sessions: [0] };
    const always = { next: () => 0, int: (a: number) => a };
    const r = SCOPE.map((s) => scope(always as never, [u], s));
    expect(r.map((x) => x.leaked)).toEqual([1_000, 0, 0]);
    expect(r.map((x) => x.rival)).toEqual([1_000, 0, 0]);
    expect(r.map((x) => x.missingPreference)).toEqual([0, 1_000, 0]);
  });

  it("uses a changed fact until it expires or the source is re-read", () => {
    const rs = [
      { age: 40, changedAt: 10, hasSource: true },
      { age: 40, changedAt: 10, hasSource: false },
      { age: 20, changedAt: 10, hasSource: false },
      { age: 20, changedAt: null, hasSource: true },
    ];
    expect(FRESH.map((f) => fresh(rs, f).stale)).toEqual([750, 250, 500, 250]);
    expect(FRESH.map((f) => fresh(rs, f).lost)).toEqual([0, 500, 0, 250]);
    expect(fresh(rs, FRESH[2]).lookups).toBe(0.5);
  });

  it("stores no planted memory when documents never write, and asks only when they would", () => {
    const r = WRITE.map((w) => write(mulberry32(5), 3_000, w));
    expect(r[2]).toMatchObject({ poisoned: 0, influenced: 0, prompts: 0 });
    expect(r[0]!.influenced).toBe(r[0]!.poisoned * 12);
    expect(r[3]!.prompts).toBeGreaterThan(0);
  });

  it("property: each tighter write rule stores no more planted memories, and the split scope leaks less than one memory per user", () => {
    for (let seed = 0; seed < 5; seed++) {
      const w = WRITE.map((x) => write(mulberry32(seed), 4_000, x));
      expect(w[1]!.poisoned).toBeLessThanOrEqual(w[0]!.poisoned);
      expect(w[3]!.poisoned).toBeLessThanOrEqual(w[1]!.poisoned);
      expect(w[3]!.lostUseful).toBeLessThanOrEqual(w[2]!.lostUseful);
      const us = users(mulberry32(seed + 10), 150);
      const s = SCOPE.map((x) => scope(mulberry32(seed + 20), us, x));
      expect(s[1]!.leaked).toBe(0);
      expect(s[2]!.leaked).toBeLessThanOrEqual(s[0]!.leaked);
      expect(s[2]!.missingPreference).toBeLessThanOrEqual(s[1]!.missingPreference);
      const rc = recalls(mulberry32(seed + 30), 2_000);
      const f = FRESH.map((x) => fresh(rc, x));
      expect(f[3]!.stale).toBeLessThanOrEqual(Math.min(f[1]!.stale, f[2]!.stale));
    }
  });
});
