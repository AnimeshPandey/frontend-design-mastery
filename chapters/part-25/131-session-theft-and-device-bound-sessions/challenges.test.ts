import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const ath = (t: string) => createHash("sha256").update(t).digest("base64url");
const jwk = { kty: "EC", crv: "P-256", x: "x", y: "y" };
const good = () => ({
  header: { typ: "dpop+jwt", alg: "ES256", jwk },
  payload: { jti: "a1", htm: "POST", htu: "https://api.example/token", iat: 1_000, ath: ath("tok"), nonce: "n1" },
});
const ctx = () => ({ method: "POST", url: "https://API.example/token?x=1#f", now: 1_030, accessToken: "tok", nonce: "n1", seen: new Set<string>(), algs: ["ES256", "EdDSA"], skew: 60 });

describe("Challenge 1: check a DPoP proof against the request it came with", () => {
  it("accepts a valid proof once and records its jti", async () => {
    // @ts-expect-error challenge
    const { checkDpopProof } = await import("./session-theft-and-device-bound-sessions.js");
    const c = ctx();
    expect(checkDpopProof(good(), c)).toEqual({ ok: true });
    expect(c.seen.has("a1")).toBe(true);
    expect(checkDpopProof(good(), c)).toEqual({ ok: false, error: "replay" });
  });

  it("names the first thing wrong", async () => {
    // @ts-expect-error challenge
    const { checkDpopProof } = await import("./session-theft-and-device-bound-sessions.js");
    const bad = (f: (p: ReturnType<typeof good>) => void) => {
      const p = good();
      f(p);
      return checkDpopProof(p, ctx()).error;
    };
    expect(bad((p) => (p.header.typ = "JWT"))).toBe("typ");
    expect(bad((p) => (p.header.alg = "none"))).toBe("alg");
    expect(bad((p) => (p.header.alg = "HS256"))).toBe("alg");
    expect(bad((p) => (p.header.jwk = { ...jwk, d: "secret" } as typeof jwk))).toBe("jwk");
    expect(bad((p) => (p.payload.htm = "GET"))).toBe("htm");
    expect(bad((p) => (p.payload.htu = "https://api.example/other"))).toBe("htu");
    expect(bad((p) => (p.payload.iat = 900))).toBe("iat");
    expect(bad((p) => (p.payload.iat = 1_091))).toBe("iat");
    expect(bad((p) => (p.payload.nonce = "old"))).toBe("nonce");
    expect(bad((p) => (p.payload.ath = ath("other")))).toBe("ath");
    expect(bad((p) => (p.payload.htm = "GET", p.header.typ = "x"))).toBe("typ");
  });

  it("skips nonce and ath when the server does not require them", async () => {
    // @ts-expect-error challenge
    const { checkDpopProof } = await import("./session-theft-and-device-bound-sessions.js");
    const p = good();
    delete (p.payload as Partial<typeof p.payload>).nonce;
    delete (p.payload as Partial<typeof p.payload>).ath;
    expect(checkDpopProof(p, { ...ctx(), nonce: undefined, accessToken: undefined })).toEqual({ ok: true });
  });
});

describe("Challenge 2: rotate refresh tokens with reuse detection", () => {
  it("rotates, detects reuse and revokes the whole family", async () => {
    // @ts-expect-error challenge
    const { createRefreshStore } = await import("./session-theft-and-device-bound-sessions.js");
    const s = createRefreshStore({ lifetimeMs: 1_000 });
    const t0 = s.start("fam", 0);
    expect(t0).toBe("fam.0");
    expect(s.refresh(t0, 10)).toEqual({ ok: true, token: "fam.1" });
    expect(s.refresh("fam.1", 20)).toEqual({ ok: true, token: "fam.2" });
    expect(s.refresh(t0, 30)).toEqual({ ok: false, error: "reused" });
    expect(s.refresh("fam.2", 40)).toEqual({ ok: false, error: "revoked" });
    expect(s.refresh("nope", 40)).toEqual({ ok: false, error: "unknown" });
  });

  it("keeps the family's absolute lifetime and lets families be revoked", async () => {
    // @ts-expect-error challenge
    const { createRefreshStore } = await import("./session-theft-and-device-bound-sessions.js");
    const s = createRefreshStore({ lifetimeMs: 100 });
    const a = s.start("a", 0);
    const b = s.start("b", 50);
    expect(s.refresh(a, 99)).toEqual({ ok: true, token: "a.1" });
    expect(s.refresh("a.1", 100)).toEqual({ ok: false, error: "expired" });
    s.revoke("b");
    expect(s.refresh(b, 60)).toEqual({ ok: false, error: "revoked" });
    expect(() => s.start("a", 200)).toThrow();
  });

  it("property: after an attacker and the page both use one token, nothing in that family works", async () => {
    // @ts-expect-error challenge
    const { createRefreshStore } = await import("./session-theft-and-device-bound-sessions.js");
    const rng = mulberry32(131);
    for (let i = 0; i < 100; i++) {
      const s = createRefreshStore({ lifetimeMs: 1e9 });
      let tok = s.start(`f${i}`, 0);
      for (let k = rng.int(0, 5); k > 0; k--) tok = s.refresh(tok, k).token;
      const attacker = s.refresh(tok, 10);
      expect(attacker.ok).toBe(true);
      expect(s.refresh(tok, 11)).toEqual({ ok: false, error: "reused" });
      expect(s.refresh(attacker.token, 12)).toEqual({ ok: false, error: "revoked" });
    }
  });
});
