import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, LINKS, METHODS, attacks, check, claims, linkPolicy, methods, signIn, visits } from "./fedcm-and-federated-sign-in.js";

describe("FedCM and federated sign-in", () => {
  it("breaks the iframe without third-party cookies and redirects only where FedCM is missing", () => {
    const noCookies = { thirdParty: false, fedcm: true, idpSession: true, starts: true };
    expect(METHODS.map((m) => signIn(noCookies, m))).toEqual([
      { works: false, navigations: 0, seen: false },
      { works: true, navigations: 0, seen: false },
      { works: true, navigations: 2, seen: false },
      { works: true, navigations: 0, seen: false },
      { works: true, navigations: 0, seen: false },
    ]);
    const old = { thirdParty: false, fedcm: false, idpSession: false, starts: true };
    expect(signIn(old, METHODS[4])).toEqual({ works: true, navigations: 2, seen: false });
    const browsing = { thirdParty: true, fedcm: true, idpSession: true, starts: false };
    expect(methods([browsing], METHODS[0])).toEqual({ completed: 0, broken: 0, navigations: 0, seen: 1 });
  });

  it("stops forged and expired tokens with a signature check, other sites with aud, and replays with a nonce", () => {
    expect(CHECKS.map((c) => check(["forged", "login csrf", "replayed", "other site"], c))).toEqual([
      { takeovers: 3, wrongAccount: 1 },
      { takeovers: 2, wrongAccount: 1 },
      { takeovers: 1, wrongAccount: 1 },
      { takeovers: 0, wrongAccount: 0 },
    ]);
  });

  it("links automatically only when the rule allows, and asks owners otherwise", () => {
    const cs = [
      { attacker: true, verified: true, trusted: false, drops: false },
      { attacker: false, verified: false, trusted: true, drops: true },
      { attacker: false, verified: true, trusted: true, drops: true },
    ];
    expect(LINKS.map((l) => linkPolicy(cs, l))).toEqual([
      { takeovers: 1, prompts: 0, duplicates: 0 },
      { takeovers: 1, prompts: 1, duplicates: 1 },
      { takeovers: 0, prompts: 1, duplicates: 1 },
      { takeovers: 0, prompts: 2, duplicates: 2 },
    ]);
  });

  it("property: the FedCM fallback completes every sign-in a redirect does with fewer navigations, and stricter rules never take over more", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const vs = visits(mulberry32(seed), 4_000);
      const m = METHODS.map((x) => methods(vs, x));
      expect(m[4]!.completed).toBe(m[2]!.completed);
      expect(m[4]!.navigations).toBeLessThanOrEqual(m[2]!.navigations);
      expect(m[0]!.completed + m[0]!.broken).toBe(m[2]!.completed);
      const c = CHECKS.map((x) => check(attacks(mulberry32(seed), 500), x).takeovers);
      for (let i = 1; i < c.length; i++) expect(c[i]).toBeLessThanOrEqual(c[i - 1]!);
      const cl = claims(mulberry32(seed), 1_000, 50);
      const l = LINKS.map((x) => linkPolicy(cl, x));
      for (let i = 1; i < l.length; i++) {
        expect(l[i]!.takeovers).toBeLessThanOrEqual(l[i - 1]!.takeovers);
        expect(l[i]!.prompts).toBeGreaterThanOrEqual(l[i - 1]!.prompts);
      }
    }
  });
});
