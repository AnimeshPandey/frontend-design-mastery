import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CHALLENGES, ENUMERATION, STUFFING, attempts, challenge, enumerate, people, signups, stuffing, type Signup } from "./account-takeover-and-abuse-defense.js";

describe("account takeover and abuse defense", () => {
  it("stops stuffing only with checks the attacker cannot spread out", () => {
    const as = [
      { valid: true, known: true, emailOwned: false },
      { valid: true, known: false, emailOwned: false },
      { valid: true, known: false, emailOwned: true },
      { valid: false, known: true, emailOwned: true },
    ];
    const ps = [{ failures: 5, sharedIp: true, breached: true, newDevice: true }];
    expect(STUFFING.map((s) => stuffing(as, ps, s))).toEqual([
      { taken: 3, refused: 0, resets: 0, prompts: 0 },
      { taken: 3, refused: 1, resets: 0, prompts: 0 },
      { taken: 3, refused: 1, resets: 0, prompts: 0 },
      { taken: 2, refused: 0, resets: 1, prompts: 0 },
      { taken: 1, refused: 0, resets: 1, prompts: 1 },
    ]);
  });

  it("leaks accounts through messages, timing and sign-up", () => {
    const en = ENUMERATION.map((e) => enumerate(mulberry32(1), 2_000, e));
    expect(en[0]!.found).toBe(en[2]!.found);
    expect(en[0]!.wrong + en[2]!.wrong + en[3]!.found + en[3]!.wrong).toBe(0);
    expect(en[1]!.found).toBeGreaterThan(en[0]!.found * 0.85);
    expect(en[1]!.wrong).toBeGreaterThan(0);
  });

  it("puzzles block people that limits do not", () => {
    const s = (o: Partial<Signup>): Signup => ({ bot: false, assistive: false, flagged: true, token: false, passes: false, ages: false, ...o });
    const ss = [s({ bot: true, passes: true }), s({ bot: true, ages: true, token: true }), s({ assistive: true }), s({ flagged: false, token: true })];
    expect(CHALLENGES.map((c) => challenge(ss, c))).toEqual([
      { abuse: 2, blocked: 0, assistiveBlocked: 0, friction: 0 },
      { abuse: 1, blocked: 2, assistiveBlocked: 1, friction: 2 },
      { abuse: 1, blocked: 1, assistiveBlocked: 1, friction: 1 },
      { abuse: 1, blocked: 0, assistiveBlocked: 0, friction: 1 },
      { abuse: 1, blocked: 0, assistiveBlocked: 0, friction: 1 },
    ]);
  });

  it("property: stacking breach checks and step-up never raises takeovers, and limits never block people", () => {
    for (let seed = 0; seed < 5; seed++) {
      const as = attempts(mulberry32(seed), 50_000);
      const ps = people(mulberry32(seed + 9), 5_000);
      const st = STUFFING.map((s) => stuffing(as, ps, s));
      expect(st[1]!.taken).toBe(st[0]!.taken);
      expect(st[2]!.taken).toBe(st[0]!.taken);
      expect(st[4]!.taken).toBeLessThanOrEqual(st[3]!.taken);
      expect(st[3]!.taken).toBeLessThanOrEqual(st[0]!.taken);
      const ch = CHALLENGES.map((c) => challenge(signups(mulberry32(seed), 2_000, 1_000), c));
      expect(ch[3]!.blocked + ch[4]!.blocked).toBe(0);
      expect(ch[4]!.friction).toBeLessThanOrEqual(ch[3]!.friction);
      expect(ch[1]!.assistiveBlocked).toBeLessThanOrEqual(ch[1]!.blocked);
    }
  });
});
