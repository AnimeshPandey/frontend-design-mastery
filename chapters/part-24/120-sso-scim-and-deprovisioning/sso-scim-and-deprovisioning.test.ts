import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CREDENTIALS, OFFBOARD, SYNC, accessEnds, accounts, changes, credentials, drift, leavers, offboard, type Account, type Change, type Leaver } from "./sso-scim-and-deprovisioning.js";

const leaver = (over: Partial<Leaver>): Leaver => ({ hrLag: 10, session: 100, rememberMe: false, refresh: 0, scim: 20, token: 0.5, tab: 0, ...over });
const account = (over: Partial<Account>): Account => ({ password: false, token: false, integration: false, known: false, oauth: false, ...over });
const change = (over: Partial<Change>): Change => ({ day: 0, leave: false, signIn: 3, hand: false, sync: 0.5, ...over });

describe("sso, scim and deprovisioning", () => {
  it("ends access when the session ends, the account is revoked, or the IdP says so", () => {
    expect(OFFBOARD.map((p) => accessEnds(leaver({}), p).end)).toEqual([100, 100, 60, 13.5]);
    expect(accessEnds(leaver({ session: 5, hrLag: 30 }), OFFBOARD[0]).end).toBe(725);
    const rm = leaver({ rememberMe: true, refresh: 2_000 });
    expect(OFFBOARD.map((p) => accessEnds(rm, p).end)).toEqual([2_260, 100, 60, 13.5]);
    expect(OFFBOARD.map((p) => accessEnds(leaver({ tab: 200 }), p).tab)).toEqual([200, 200, 200, 11]);
  });

  it("counts credentials that outlive deactivation and integrations that break", () => {
    const as = [account({ password: true }), account({ token: true, integration: true, known: true }), account({ token: true, integration: true }), account({ oauth: true })];
    expect(CREDENTIALS.map((p) => credentials(as, p))).toEqual([
      { working: 1_000, broken: 0 },
      { working: 750, broken: 0 },
      { working: 0, broken: 500 },
      { working: 0, broken: 250 },
    ]);
  });

  it("keeps a mover's old access until the next sign-in, sync or reconcile", () => {
    const cs = [change({}), change({ day: 85, hand: true, signIn: 1 }), change({ leave: true })];
    const r = SYNC.map((p) => drift(cs, p));
    expect(r[0]).toEqual({ staleDays: (3 + 6) / 2, orphans: 1, handLeft: 1 });
    expect(r[1]).toEqual({ staleDays: (0.5 + 5.5) / 2, orphans: 0, handLeft: 1 });
    expect(r[3]!.staleDays).toBeCloseTo((2 * 0.5 * (40 / 1_440) + 3.5) / 2);
    expect(r[3]!.handLeft).toBe(0);
  });

  it("property: each added control never lengthens anyone's access", () => {
    for (let seed = 0; seed < 5; seed++) {
      for (const l of leavers(mulberry32(seed), 500)) {
        const ends = OFFBOARD.map((p) => accessEnds(l, p));
        for (let i = 1; i < ends.length; i++) {
          expect(ends[i]!.end).toBeLessThanOrEqual(ends[i - 1]!.end);
          expect(ends[i]!.tab).toBeLessThanOrEqual(ends[i - 1]!.tab);
        }
      }
      const o = OFFBOARD.map((p) => offboard(leavers(mulberry32(seed), 500), p));
      expect(o[3]!.afterHour).toBe(0);
      const c = CREDENTIALS.map((p) => credentials(accounts(mulberry32(seed + 1), 500), p));
      expect(c[1]!.working).toBeLessThanOrEqual(c[0]!.working);
      expect(c[3]!.broken).toBeLessThanOrEqual(c[2]!.broken);
      const d = SYNC.map((p) => drift(changes(mulberry32(seed + 2), 2_000), p));
      expect(d[2]!.staleDays).toBeLessThanOrEqual(d[1]!.staleDays);
      expect(d[3]!.staleDays).toBeLessThanOrEqual(d[2]!.staleDays);
      expect(d[3]!.handLeft).toBeLessThanOrEqual(d[2]!.handLeft);
    }
  });
});
