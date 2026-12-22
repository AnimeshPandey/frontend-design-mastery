import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { PROTECT, RECORD, SUPPORT, actions, protect, record, support, tampers, tickets, type Action, type Tamper, type Ticket } from "./audit-logs-and-support-access.js";

const act = (over: Partial<Action>): Action => ({ kind: "read", clientSide: false, lost: false, forged: false, ...over });
const ticket = (over: Partial<Ticket>): Ticket => ({ actions: 10, urgent: false, curious: false, browsed: 100, approval: 60, ...over });
const tamper = (over: Partial<Tamper>): Tamper => ({ dbAdmin: true, naive: false, delay: 0.5, digest: 0.2, ...over });

describe("audit logs and support access", () => {
  it("misses what each source cannot see", () => {
    const as = [act({ lost: true }), act({ kind: "write", forged: true }), act({ kind: "export", clientSide: true }), act({ kind: "export" })];
    expect(RECORD.map((p) => record(as, p))).toEqual([
      { reads: 2_500, exports: 0, forged: 2_500 },
      { reads: 2_500, exports: 5_000, forged: 0 },
      { reads: 0, exports: 2_500, forged: 0 },
      { reads: 0, exports: 0, forged: 0 },
    ]);
  });

  it("accepts a forged browser event only if it arrives", () => {
    const as: Action[] = [
      { kind: "read", clientSide: false, lost: false, forged: true },
      { kind: "read", clientSide: false, lost: true, forged: true },
    ];
    expect(record(as, RECORD[0]).forged).toBe(5_000);
  });

  it("names the engineer, limits what they read, and lets urgent tickets skip the wait", () => {
    const ts = [ticket({ curious: true }), ticket({ urgent: true, approval: 90 }), ticket({ approval: 10 })];
    const r = SUPPORT.map((p) => support(ts, p));
    expect(r.map((x) => [x.wrongName, x.outside, x.wait])).toEqual([
      [10_000, 100_000 / 3, 0],
      [10_000, 40_000 / 3, 0],
      [0, 0, 60],
      [0, 0, 10],
    ]);
    expect(r[2]!.urgentLate).toBeCloseTo(1_000 / 3);
    expect(r[3]!.urgentLate).toBe(0);
  });

  it("blocks, detects or misses each kind of tampering", () => {
    const ts = [tamper({ dbAdmin: false }), tamper({ naive: true }), tamper({}), tamper({ delay: 0.1 })];
    expect(PROTECT.map((p) => protect(ts, p))).toEqual([
      { blocked: 0, detected: 0, undetected: 4 },
      { blocked: 1, detected: 0, undetected: 3 },
      { blocked: 1, detected: 1, undetected: 2 },
      { blocked: 1, detected: 2, undetected: 1 },
    ]);
  });

  it("property: every added control records more, names more and detects more", () => {
    for (let seed = 0; seed < 5; seed++) {
      const r = RECORD.map((p) => record(actions(mulberry32(seed), 5_000), p));
      expect(r[3]).toEqual({ reads: 0, exports: 0, forged: 0 });
      expect(r[3]!.exports).toBeLessThanOrEqual(r[2]!.exports);
      expect(r[2]!.reads + r[2]!.exports).toBeLessThanOrEqual(r[1]!.reads + r[1]!.exports);
      const s = SUPPORT.map((p) => support(tickets(mulberry32(seed + 1), 500), p));
      expect(s[1]!.outside).toBeLessThanOrEqual(s[0]!.outside);
      expect(s[3]!.urgentLate).toBe(0);
      expect(s[3]!.wait).toBeLessThanOrEqual(s[2]!.wait);
      const t = PROTECT.map((p) => protect(tampers(mulberry32(seed + 2), 500), p));
      for (let i = 1; i < t.length; i++) expect(t[i]!.undetected).toBeLessThanOrEqual(t[i - 1]!.undetected);
      expect(t.every((x) => x.blocked + x.detected + x.undetected === 500)).toBe(true);
    }
  });
});
