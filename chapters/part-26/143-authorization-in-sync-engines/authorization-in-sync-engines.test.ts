import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  DAYS,
  REVOKE,
  SYNC,
  WRITES,
  exits,
  exposure,
  lockedOut,
  onlineDays,
  readableDays,
  removedAt,
  revoke,
  staleEdits,
  workspace,
  writes,
  type Exit,
  type User,
} from "./authorization-in-sync-engines.js";

const always = () => Array.from({ length: DAYS }, () => true);
const offline = (days: number[]) => {
  const on = always();
  for (const d of days) on[d] = false;
  return on;
};

describe("authorization in sync engines", () => {
  it("removes a left project at the next reset, the next weekly index rebuild, or the next sync", () => {
    const u: User = { online: offline([10, 11, 12, 13, 14]), resets: [200], members: [] };
    expect(SYNC.map((s) => removedAt(u, 10, s))).toEqual([DAYS, 200, 21, 15]);
  });

  it("counts rows a device holds that its user may not read", () => {
    const ws = { rows: [100, 50], users: [{ online: always(), resets: [], members: [{ project: 0, from: 0, to: 100 }, { project: 1, from: 100, to: DAYS }] }] };
    expect(SYNC.map((s) => exposure(ws, s))).toEqual([
      { notAllowed: 86.3, synced: 150, longest: 265 },
      { notAllowed: 72.6, synced: 136, longest: 265 },
      { notAllowed: 1.4, synced: 65, longest: 5 },
      { notAllowed: 0, synced: 64, longest: 0 },
    ]);
  });

  it("keeps data readable until logout, a refused sync or the lease, and locks out long offline spells", () => {
    const leaver: Exit = { lost: false, day: 300, logsOut: false, hostile: false, reconnect: 0.5, wiped: 14 };
    const stolen: Exit = { lost: true, day: 100, logsOut: false, hostile: true, reconnect: 1, wiped: Infinity };
    expect(REVOKE.map((r) => readableDays(leaver, r))).toEqual([14, 14, 0.5, 0.5, 0.5]);
    expect(REVOKE.map((r) => readableDays(stolen, r))).toEqual([265, 265, 265, 7, 1]);
    expect([Infinity, 7, 1].map((l) => lockedOut([[true, false, false, false, true], [false, false]], l))).toEqual([0, 0, 3]);
  });

  it("finds edits queued across a loss of access and decides their fate", () => {
    const ws = { rows: [10, 10], users: [{ online: offline([8, 9, 10, 11]), resets: [], members: [{ project: 0, from: 0, to: 10 }] }] };
    expect(staleEdits(ws)).toEqual({ before: 14, after: 14 });
    expect(WRITES.map((w) => writes({ before: 3, after: 2 }, 5, w))).toEqual([
      { applied: 10, forged: 5, lost: 0, drafts: 0 },
      { applied: 8, forged: 5, lost: 2, drafts: 0 },
      { applied: 0, forged: 0, lost: 5, drafts: 0 },
      { applied: 0, forged: 0, lost: 0, drafts: 5 },
    ]);
  });

  it("property: purging beats a stale index, each revocation step never leaves more readable, and shorter leases lock out more", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const ws = workspace(mulberry32(seed), 50, 20, 5_000);
      const e = SYNC.map((s) => exposure(ws, s).notAllowed);
      expect(e[3]).toBeLessThanOrEqual(e[2]!);
      for (const x of e) expect(x).toBeLessThanOrEqual(e[0]!);
      const rng = mulberry32(seed + 100);
      const staff = Array.from({ length: 100 }, () => onlineDays(rng, DAYS, 0.02, 2));
      const r = REVOKE.map((x) => revoke(exits(mulberry32(seed), 40, 10), staff, x));
      for (let i = 1; i < r.length; i++) {
        expect(r[i]!.readable).toBeLessThanOrEqual(r[i - 1]!.readable);
        expect(r[i]!.locked).toBeGreaterThanOrEqual(r[i - 1]!.locked);
      }
    }
  });
});
