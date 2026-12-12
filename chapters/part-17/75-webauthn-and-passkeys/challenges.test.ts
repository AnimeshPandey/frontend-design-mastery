import { describe, expect, it } from "vitest";
import { ORIGIN, RP_ID, createAuthenticator, sha, signAssertion } from "./webauthn-and-passkeys.js";

describe("Challenge 1 — challenge store", () => {
  it("issues single-use challenges bound to a session, with a TTL and a cap on outstanding ones", async () => {
    // @ts-expect-error challenge
    const { createChallengeStore } = await import("./webauthn-and-passkeys.js");
    const store = createChallengeStore({ ttl: 300, maxPerSession: 2 });
    const a = store.issue("s1", 0);
    const b = store.issue("s1", 10);
    expect(a).not.toBe(b);
    expect(store.consume("s2", a, 20)).toBe(false);
    expect(store.consume("s1", a, 20)).toBe(true);
    expect(store.consume("s1", a, 21)).toBe(false);
    expect(store.consume("s1", b, 311)).toBe(false);
    const c = store.issue("s1", 400);
    const d = store.issue("s1", 401);
    const e = store.issue("s1", 402);
    expect(store.consume("s1", c, 403)).toBe(false);
    expect([store.consume("s1", d, 403), store.consume("s1", e, 403)]).toEqual([true, true]);
    expect(store.consume("s1", "made-up", 403)).toBe(false);
    const f = store.issue("s3", 1_000);
    expect(store.consume("s3", f, 1_300)).toBe(true);
  });
});

describe("Challenge 2 — credential binding", () => {
  it("ties each credential to one account and rejects counters that do not move forward", async () => {
    // @ts-expect-error challenge
    const { createCredentialRegistry } = await import("./webauthn-and-passkeys.js");
    const reg = createCredentialRegistry();
    reg.register("ann", "cred-a", "secret-a");
    reg.register("bob", "cred-b", "secret-b");
    const ann = createAuthenticator("secret-a", "cred-a", RP_ID);
    const a1 = ann.get(RP_ID, "c1", ORIGIN)!;
    expect(reg.verify("bob", a1)).toBe("wrong user");
    expect(reg.verify("ann", a1)).toBe("ok");
    const a2 = ann.get(RP_ID, "c2", ORIGIN)!;
    expect(reg.verify("ann", a2)).toBe("ok");
    expect(reg.verify("ann", a1)).toBe("counter did not increase");
    const clone = createAuthenticator("secret-a", "cred-a", RP_ID);
    expect(reg.verify("ann", clone.get(RP_ID, "c3", ORIGIN)!)).toBe("counter did not increase");
    expect(reg.verify("ann", { ...a2, signCount: 99 })).toBe("bad signature");
    expect(reg.verify("ann", createAuthenticator("x", "cred-x", RP_ID).get(RP_ID, "c4", ORIGIN)!)).toBe("unknown credential");
    reg.register("cat", "cred-c", "secret-c");
    const zero = (challenge: string) => {
      const clientData = JSON.stringify({ type: "webauthn.get", challenge, origin: ORIGIN });
      return { credentialId: "cred-c", clientData, rpIdHash: sha(RP_ID), signCount: 0, signature: signAssertion("secret-c", sha(RP_ID), clientData, 0) };
    };
    expect([reg.verify("cat", zero("c5")), reg.verify("cat", zero("c6"))]).toEqual(["ok", "ok"]);
  });
});
