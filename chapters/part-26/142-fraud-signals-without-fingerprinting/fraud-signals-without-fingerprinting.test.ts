import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CONSENT, LIMITS, SIGNALS, charges, consent, limit, score, sessions, type Charge, type Session } from "./fraud-signals-without-fingerprinting.js";

const s = (o: Partial<Session>): Session => ({ fraud: false, amount: 10, reused: false, risky: false, token: false, eu: false, consents: false, passesStepUp: true, ...o });

describe("fraud signals without fingerprinting", () => {
  it("blocks shared devices with a fingerprint, spares token holders, and turns blocks into step-ups", () => {
    const family = s({ reused: true, risky: true, token: true });
    const newcomer = s({ risky: true });
    const fraud = s({ fraud: true, amount: 100, risky: true, passesStepUp: false });
    expect(SIGNALS.map((x) => score([family, newcomer, fraud], x))).toEqual([
      { lost: 100, blocked: 1, challenged: 0 },
      { lost: 0, blocked: 2, challenged: 0 },
      { lost: 0, blocked: 1, challenged: 0 },
      { lost: 0, blocked: 0, challenged: 1 },
    ]);
  });

  it("loses the fingerprint on exactly the people who decline, and fraudsters decline", () => {
    const fraud = s({ fraud: true, amount: 100, reused: true, eu: true });
    const honest = s({ eu: true });
    expect(CONSENT.map((c) => consent([fraud, honest], c))).toEqual([
      { lost: 0, blocked: 0, unconsented: 2 },
      { lost: 100, blocked: 0, unconsented: 0 },
      { lost: 0, blocked: 1, unconsented: 0 },
      { lost: 100, blocked: 0, unconsented: 0 },
    ]);
  });

  it("answers tests until a limit trips, and blocks honest charges caught behind it", () => {
    const c = (o: Partial<Charge>): Charge => ({ fraud: true, ip: 1, bin: 0, at: 0, hour: 0, shared: false, guest: true, token: false, passes: false, ...o });
    const run = [...Array.from({ length: 12 }, (_, i) => c({ at: i / 100 })), c({ fraud: false, ip: 99, at: 0.9 })];
    expect(LIMITS.map((l) => limit(run, l))).toEqual([
      { answered: 12, blocked: 0, challenged: 0 },
      { answered: 5, blocked: 0, challenged: 0 },
      { answered: 10, blocked: 1, challenged: 0 },
      { answered: 12, blocked: 0, challenged: 0 },
    ]);
  });

  it("property: tokens and step-up never block more honest customers, and every limit answers no more tests than none", () => {
    for (let seed = 1; seed <= 15; seed++) {
      const ss = sessions(mulberry32(seed), 3_000, 200);
      const r = SIGNALS.map((x) => score(ss, x));
      expect(r[2]!.blocked).toBeLessThanOrEqual(r[1]!.blocked);
      expect(r[3]!.blocked).toBeLessThanOrEqual(r[2]!.blocked);
      const k = CONSENT.map((x) => consent(ss, x));
      expect(k[2]!.blocked).toBeGreaterThanOrEqual(k[1]!.blocked);
      expect(k[1]!.unconsented + k[2]!.unconsented + k[3]!.unconsented).toBe(0);
      const cs = charges(mulberry32(seed), 3_000, 600);
      const l = LIMITS.map((x) => limit(cs, x));
      for (const x of l) expect(x.answered).toBeLessThanOrEqual(l[0]!.answered);
    }
  });
});
