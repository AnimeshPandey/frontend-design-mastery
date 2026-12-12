import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ORIGIN, RP_ID, createAuthenticator, createServer, phishing, replays, rpIdAllowed } from "./webauthn-and-passkeys.js";

describe("relying party ID", () => {
  it("allows the RP ID's own host and its subdomains only", () => {
    expect(rpIdAllowed(RP_ID, "https://example.com")).toBe(true);
    expect(rpIdAllowed(RP_ID, "https://login.example.com")).toBe(true);
    expect(rpIdAllowed(RP_ID, "https://example-login.com")).toBe(false);
    expect(rpIdAllowed(RP_ID, "https://example.com.evil.test")).toBe(false);
  });

  it("server rejects an origin it did not expect even when the browser allowed the RP ID", () => {
    const server = createServer("s", "single-use challenge, 5-minute TTL");
    const auth = createAuthenticator("s", "c", RP_ID);
    expect(server.verify(auth.get(RP_ID, server.challenge(0), "https://login.example.com")!, 1)).toBe(false);
    expect(server.verify(auth.get(RP_ID, server.challenge(0), ORIGIN)!, 1)).toBe(true);
    const forged = auth.get(RP_ID, server.challenge(0), ORIGIN)!;
    expect(server.verify({ ...forged, signCount: forged.signCount + 1 }, 1)).toBe(false);
  });
});

describe("attacks", () => {
  it("property: passkeys are never phished, and one-time codes never beat passwords", () => {
    for (let seed = 0; seed < 10; seed++) {
      const run = (f: Parameters<typeof phishing>[2]) => phishing(mulberry32(seed), 2_000, f);
      const [pw, otp, pk] = [run("password"), run("password and one-time code"), run("passkey")];
      expect(pk.takenOver).toBe(0);
      expect(otp.takenOver).toBeLessThanOrEqual(pw.takenOver);
      expect([pw.visited, otp.visited]).toEqual([pk.visited, pk.visited]);
    }
  });

  it("property: single-use challenges with a TTL reject every replay and every stale sign-in", () => {
    for (let seed = 0; seed < 10; seed++) {
      const r = replays(mulberry32(seed), "single-use challenge, 5-minute TTL", 200, 50);
      expect([r.staleAccepted, r.replayAccepted]).toEqual([0, 0]);
      expect(replays(mulberry32(seed), "signature only", 200, 50).replayAccepted).toBe(50);
    }
  });
});
