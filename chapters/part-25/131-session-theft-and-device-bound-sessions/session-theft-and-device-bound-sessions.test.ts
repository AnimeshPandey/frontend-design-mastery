import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, HOURS, REFRESH, STORAGE, access, detect, refresh, sessions, stolenRefresh, storage, victims } from "./session-theft-and-device-bound-sessions.js";

const v = { dwell: 0.5, revokedAfter: Infinity, supported: true, ageAtTheft: 2, nextVisit: 20 };

describe("session theft and device-bound sessions", () => {
  it("limits XSS to the open page once tokens leave the browser, and infostealers only with short or bound sessions", () => {
    expect(STORAGE.map((s) => access(v, s))).toEqual([
      { xss: HOURS.session, stealer: HOURS.session },
      { xss: 0.5 + HOURS.accessToken, stealer: HOURS.session },
      { xss: 0.5, stealer: HOURS.session },
      { xss: 0.5, stealer: HOURS.shortSession - 2 },
      { xss: 0.5, stealer: HOURS.boundCookie },
    ]);
    expect(access({ ...v, supported: false, revokedAfter: 48 }, STORAGE[4]).stealer).toBe(48);
  });

  it("separates checks that sign people out from checks that ask them to prove it", () => {
    const base = { stolen: false, ip: true, asn: true, country: false, ua: false, bound: false, failsStepUp: false };
    const ss = [base, { ...base, stolen: true, failsStepUp: true }, { ...base, stolen: true, ip: false, asn: false, bound: true, failsStepUp: true }];
    expect(DETECT.map((d) => detect(ss, d))).toEqual([
      { caught: 0, signedOut: 0, prompts: 0 },
      { caught: 1, signedOut: 1, prompts: 0 },
      { caught: 0, signedOut: 0, prompts: 0 },
      { caught: 1, signedOut: 0, prompts: 1 },
      { caught: 2, signedOut: 0, prompts: 1 },
    ]);
  });

  it("ends a stolen rotating token at the next legitimate refresh, unless a reload starts a new family", () => {
    const closing = { ...v, dwell: 0.05 };
    expect(REFRESH.map((r) => stolenRefresh(v, r))).toEqual([HOURS.session, HOURS.refreshEvery, HOURS.refreshEvery, 0.5 + HOURS.refreshEvery, 0.5]);
    expect(REFRESH.map((r) => stolenRefresh(closing, r))).toEqual([HOURS.session, 0.05 + 20, HOURS.session, 0.05 + HOURS.refreshEvery, 0.05]);
  });

  it("property: moving the credential out of the browser never helps the XSS attacker, and nonces never lengthen access", () => {
    for (let seed = 0; seed < 5; seed++) {
      const vs = victims(mulberry32(seed), 2_000);
      const st = STORAGE.map((s) => storage(vs, s));
      for (const r of st.slice(2)) expect(r.xss).toBeLessThanOrEqual(st[1]!.xss);
      expect(st[3]!.stealer).toBeLessThan(st[2]!.stealer);
      const re = REFRESH.map((r) => refresh(vs, r).mean);
      expect(re[4]!).toBeLessThanOrEqual(re[3]!);
      expect(re[1]!).toBeLessThan(re[2]!);
      const de = DETECT.map((d) => detect(sessions(mulberry32(seed + 1), 5_000, 50), d));
      expect(de[4]!.caught).toBeGreaterThanOrEqual(de[3]!.caught);
    }
  });
});
