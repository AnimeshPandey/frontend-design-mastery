import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { MEMBERSHIP, RECOVERY, SEARCH, YEAR, groups, libraries, membership, minutesToSearch, people, perRemoval, recover, search, type Person } from "./end-to-end-encryption-in-web-apps.js";

const person = (over: Partial<Person>): Person => ({ losesAll: false, forgets: false, weak: false, prf: true, findsKey: true, providerLost: false, ...over });

describe("end-to-end encryption in web apps", () => {
  it("trades lost data against what a server breach exposes", () => {
    const ps = [person({ losesAll: true, forgets: true }), person({ weak: true }), person({ losesAll: true, prf: false, findsKey: false }), person({ losesAll: true, providerLost: true })];
    expect(RECOVERY.map((p) => recover(ps, p))).toEqual([
      { lost: 3, exposed: 0, serverReads: false },
      { lost: 0, exposed: 4, serverReads: true },
      { lost: 1, exposed: 1, serverReads: false },
      { lost: 2, exposed: 0, serverReads: false },
    ]);
  });

  it("costs one encryption per member to rotate pairwise and a path's worth in a tree", () => {
    expect(perRemoval(8, "pairwise")).toBe(7);
    expect(perRemoval(8, "tree")).toBe(3);
    expect(perRemoval(5_000, "tree")).toBe(13);
    const g = { size: 8, removals: [YEAR - 10], theft: YEAR - 100, update: 2 };
    const r = MEMBERSHIP.map((p) => membership([g], p));
    expect(r.map((x) => x.encryptions)).toEqual([0, 7, 3, 3 + 8 * 52 * 3]);
    expect(r[0]!.afterRemoval).toBeCloseTo(0.8 * 10);
    expect(r.slice(1).every((x) => x.afterRemoval === 0)).toBe(true);
    expect(r.map((x) => x.afterTheft)).toEqual([80, 80, 80, 1.6].map((v) => expect.closeTo(v)));
    expect(membership([g, { ...g, theft: null }], MEMBERSHIP[2]).afterTheft).toBeCloseTo(80);
  });

  it("builds search on a new device at the rates of each approach", () => {
    expect(SEARCH.map((p) => minutesToSearch({ docs: 2_400 }, p.mode))).toEqual([0, Infinity, 1, 2_400 * 2 / 5_000 / 60]);
    const r = search([{ docs: 100 }, { docs: 1_000 }], SEARCH[1]);
    expect(r.firstHour).toBeCloseTo(((10 / 100 + 10 / 1_000) / 2) * 100);
  });

  it("property: a passkey backup never exposes anyone, weekly updates never leave more readable, and a shared index is never slower", () => {
    for (let seed = 0; seed < 5; seed++) {
      const ps = people(mulberry32(seed), 2_000);
      const rc = RECOVERY.map((p) => recover(ps, p));
      expect(rc[3]!.exposed).toBe(0);
      expect(rc[3]!.lost).toBeLessThanOrEqual(rc[0]!.lost);
      const mb = MEMBERSHIP.map((p) => membership(groups(mulberry32(seed + 1), 200), p));
      expect(mb[3]!.afterTheft).toBeLessThanOrEqual(mb[2]!.afterTheft);
      expect(mb[2]!.encryptions).toBeLessThanOrEqual(mb[1]!.encryptions);
      for (const l of libraries(mulberry32(seed + 2), 200)) expect(minutesToSearch(l, "shared")).toBeLessThanOrEqual(minutesToSearch(l, "rebuild"));
    }
  });
});
