import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, EVICT, REVOKE, badTime, clients, detect, evict, incidents, revoke } from "./browser-incident-response.js";

const P = 5 / 60;

describe("browser incident response", () => {
  it("keeps service worker clients on the bad build until a worker that skips waiting takes over", () => {
    const c = { openFor: 3, returnsAfter: 30, session: 1, sw: true, dirty: true };
    expect(EVICT.map((e) => badTime(c, e))).toEqual([
      { hours: 4, end: 34, forced: false },
      { hours: 4, end: 34, forced: true },
      { hours: 2 * P, end: 2 * P, forced: true },
      { hours: 2 * P, end: 2 * P, forced: true },
    ]);
    const plain = { ...c, sw: false };
    expect(EVICT.map((e) => badTime(plain, e).hours)).toEqual([3, P, P, P]);
    const quick = { ...c, openFor: 0.05 };
    expect(badTime(quick, EVICT[2])).toEqual({ hours: 0.05 + 2 * P, end: 30.05 + 2 * P, forced: false });
  });

  it("trades stolen sessions left usable against people signed out", () => {
    expect(REVOKE.map((r) => revoke(r, 100, 20, 0.1, 40))).toEqual([
      { usable: 20, signedOut: 0 },
      { usable: 0, signedOut: 100 },
      { usable: 2, signedOut: 18 },
      { usable: 0, signedOut: 40 },
    ]);
  });

  it("takes the earliest signal each detection setup can see", () => {
    const is = [
      { thirdParty: true, newDomain: true, errors: true, reported: 10, alerted: 2, csp: 0.5 },
      { thirdParty: false, newDomain: false, errors: true, reported: 10, alerted: 3, csp: 0.5 },
    ];
    expect(DETECT.map((d) => detect(is, d))).toEqual([
      { hours: 20, withinHour: 0, prevented: 0 },
      { hours: 5, withinHour: 0, prevented: 0 },
      { hours: 4, withinHour: 1, prevented: 0 },
      { hours: 3, withinHour: 0, prevented: 1 },
    ]);
  });

  it("property: each eviction step never leaves more client-hours, and saving drafts loses none", () => {
    for (let seed = 0; seed < 5; seed++) {
      const ev = EVICT.map((e) => evict(clients(mulberry32(seed), 5_000), e));
      for (let i = 1; i < ev.length; i++) expect(ev[i]!.hours).toBeLessThanOrEqual(ev[i - 1]!.hours);
      expect(ev[3]!.lost).toBe(0);
      expect(ev[2]!.dayLater).toBeLessThanOrEqual(ev[0]!.dayLater);
      const de = DETECT.map((d) => detect(incidents(mulberry32(seed), 50), d));
      for (let i = 1; i < de.length; i++) expect(de[i]!.hours).toBeLessThanOrEqual(de[i - 1]!.hours);
    }
  });
});
