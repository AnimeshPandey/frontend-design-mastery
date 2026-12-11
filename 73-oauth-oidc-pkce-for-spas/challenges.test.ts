import { describe, expect, it } from "vitest";

describe("Challenge 1 — PKCE S256 verification", () => {
  it("accepts only a well-formed verifier whose S256 hash matches the stored challenge", async () => {
    // @ts-expect-error challenge
    const { verifyPkce } = await import("./oauth-oidc-pkce-for-spas.js");
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
    expect(verifyPkce({ challenge, method: "S256" }, verifier)).toBe(true);
    expect(verifyPkce({ challenge, method: "S256" }, verifier.slice(0, -1) + "l")).toBe(false);
    expect(verifyPkce({ challenge: verifier, method: "plain" }, verifier)).toBe(false);
    expect(verifyPkce({ challenge: challenge + "=", method: "S256" }, verifier)).toBe(false);
    const short = "a".repeat(42);
    expect(verifyPkce({ challenge: "x", method: "S256" }, short)).toBe(false);
    expect(verifyPkce({ challenge: "x", method: "S256" }, "a".repeat(129))).toBe(false);
    expect(verifyPkce({ challenge: "x", method: "S256" }, "a".repeat(42) + "!")).toBe(false);
    expect(verifyPkce({ challenge, method: "S256" }, undefined)).toBe(false);
  });
});

describe("Challenge 2 — refresh token rotation with reuse detection", () => {
  it("rotates on every use, revokes the whole family on reuse, and ends at the absolute lifetime", async () => {
    // @ts-expect-error challenge
    const { createRefreshStore } = await import("./oauth-oidc-pkce-for-spas.js");
    const store = createRefreshStore({ maxLifetime: 1_440 });
    const t0 = store.issue("ann", 0);
    const t1 = store.refresh(t0, 15);
    expect(typeof t1).toBe("string");
    expect(t1).not.toBe(t0);
    const t2 = store.refresh(t1, 30);
    expect(typeof t2).toBe("string");
    expect(store.refresh(t1, 31)).toBe(null);
    expect(store.refresh(t2, 32)).toBe(null);
    const b0 = store.issue("bob", 100);
    const b1 = store.refresh(b0, 200);
    expect(store.refresh(b1, 1_539)).not.toBe(null);
    const late = store.issue("cat", 0);
    expect(store.refresh(late, 1_441)).toBe(null);
    expect(store.refresh("forged-token", 10)).toBe(null);
    const d0 = store.issue("dan", 0);
    store.revoke(d0);
    expect(store.refresh(d0, 1)).toBe(null);
  });
});
