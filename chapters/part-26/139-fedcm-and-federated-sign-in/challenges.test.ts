import { describe, expect, it } from "vitest";

describe("Challenge 1: validate ID token claims after the signature check", () => {
  const expected = { iss: "https://idp.example", clientId: "rp-1", nonce: "n-42", now: 1_000, skew: 30, maxAge: 600 };
  const good = { iss: "https://idp.example", aud: "rp-1", exp: 1_100, iat: 990, nonce: "n-42" };

  it("accepts a good token and reports each problem in a fixed order", async () => {
    // @ts-expect-error challenge
    const { checkIdToken } = await import("./fedcm-and-federated-sign-in.js");
    expect(checkIdToken(good, expected)).toEqual([]);
    expect(checkIdToken({ ...good, iss: "https://idp.example/" }, expected)).toEqual(["issuer"]);
    expect(checkIdToken({ ...good, aud: "rp-2", nonce: "n-41" }, expected)).toEqual(["audience", "nonce"]);
    expect(checkIdToken({ ...good, exp: 970 }, expected)).toEqual(["expired"]);
    expect(checkIdToken({ ...good, exp: 971 }, expected)).toEqual([]);
    expect(checkIdToken({ ...good, iat: 1_031 }, expected)).toEqual(["issued in the future"]);
    expect(checkIdToken({ ...good, iat: 399 }, expected)).toEqual(["too old"]);
    expect(checkIdToken({ iss: good.iss, aud: good.aud, exp: good.exp, iat: good.iat }, expected)).toEqual(["nonce"]);
  });

  it("handles several audiences and the authorized party", async () => {
    // @ts-expect-error challenge
    const { checkIdToken } = await import("./fedcm-and-federated-sign-in.js");
    expect(checkIdToken({ ...good, aud: ["rp-1", "api-9"], azp: "rp-1" }, { ...expected, trusted: ["api-9"] })).toEqual([]);
    expect(checkIdToken({ ...good, aud: ["rp-1", "api-9"], azp: "rp-1" }, expected)).toEqual(["audience"]);
    expect(checkIdToken({ ...good, aud: ["rp-1", "api-9"] }, { ...expected, trusted: ["api-9"] })).toEqual(["authorized party"]);
    expect(checkIdToken({ ...good, azp: "rp-2" }, expected)).toEqual(["authorized party"]);
    expect(checkIdToken({ ...good, iss: "x", aud: [], exp: 0, iat: 2_000, nonce: "" }, expected)).toEqual(["issuer", "audience", "expired", "issued in the future", "nonce"]);
  });
});

describe("Challenge 2: decide what to do with a federated sign-in", () => {
  const accounts = [
    { id: "u1", email: "Ana@Example.com", links: [{ iss: "https://idp.a", sub: "111" }] },
    { id: "u2", email: "ben@example.com", links: [] },
  ];
  const trusted = ["https://idp.a"];

  it("signs in on a known iss and sub, whatever the email says", async () => {
    // @ts-expect-error challenge
    const { linkAction } = await import("./fedcm-and-federated-sign-in.js");
    expect(linkAction({ iss: "https://idp.a", sub: "111", email: "someone@else.com" }, accounts, trusted)).toEqual({ action: "sign in", account: "u1" });
    expect(linkAction({ iss: "https://idp.b", sub: "111", email: "zed@example.com", email_verified: true }, accounts, trusted)).toEqual({ action: "create" });
  });

  it("links on a verified email from a trusted issuer, and asks for proof otherwise", async () => {
    // @ts-expect-error challenge
    const { linkAction } = await import("./fedcm-and-federated-sign-in.js");
    expect(linkAction({ iss: "https://idp.a", sub: "222", email: " BEN@example.com ", email_verified: true }, accounts, trusted)).toEqual({ action: "link", account: "u2" });
    expect(linkAction({ iss: "https://idp.b", sub: "222", email: "ben@example.com", email_verified: true }, accounts, trusted)).toEqual({ action: "prove ownership", account: "u2" });
    expect(linkAction({ iss: "https://idp.a", sub: "333", email: "ana@example.com" }, accounts, trusted)).toEqual({ action: "prove ownership", account: "u1" });
    expect(linkAction({ iss: "https://idp.a", sub: "444" }, accounts, trusted)).toEqual({ action: "create" });
  });
});
