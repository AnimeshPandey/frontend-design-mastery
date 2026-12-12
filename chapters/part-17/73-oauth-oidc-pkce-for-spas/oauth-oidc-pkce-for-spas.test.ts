import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { createAuthServer, randomString, s256, signIns, xssAftermath } from "./oauth-oidc-pkce-for-spas.js";

describe("authorization server", () => {
  it("hashes the RFC 7636 Appendix B verifier to its challenge", () => {
    expect(s256("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("redeems a code once, and only with the matching verifier when it has a challenge", () => {
    const as = createAuthServer();
    const v = randomString(mulberry32(1));
    const code = as.authorize("ann", s256(v));
    expect(as.token(code)).toBe(null);
    expect(as.token(code, "x".repeat(43))).toBe(null);
    expect(as.token(code, v)).toBe("ann");
    expect(as.token(code, v)).toBe(null);
    const plain = as.authorize("bob");
    expect(as.token(plain)).toBe("bob");
  });
});

describe("attacks", () => {
  it("property: PKCE stops interception and injection, state stops injection only", () => {
    for (let seed = 0; seed < 12; seed++) {
      const run = (pkce: boolean, state: boolean) => signIns(mulberry32(seed), { pkce, state }, 200, 0.1, 0.1);
      const none = run(false, false);
      expect(none.attackerRedeemed).toBe(none.intercepted);
      expect(none.forgedAccepted).toBe(none.forged);
      const stateOnly = run(false, true);
      expect([stateOnly.attackerRedeemed, stateOnly.forgedAccepted]).toEqual([stateOnly.intercepted, 0]);
      for (const state of [false, true]) {
        const r = run(true, state);
        expect([r.attackerRedeemed, r.forgedAccepted]).toEqual([0, 0]);
      }
    }
  });

  it("keeps tokens out of reach behind a backend-for-frontend", () => {
    const rng = () => mulberry32(9);
    expect(xssAftermath(rng(), "backend-for-frontend, HttpOnly session cookie", 200)).toEqual({ exfiltrated: 0, meanHours: 0 });
    expect(xssAftermath(rng(), "localStorage, refresh token lasts 30 days", 200).meanHours).toBe(720);
    const rotating = xssAftermath(rng(), "memory, rotating refresh token, 24 h limit", 200);
    expect(rotating.exfiltrated).toBe(200);
    expect(rotating.meanHours).toBeLessThan(24);
  });
});
