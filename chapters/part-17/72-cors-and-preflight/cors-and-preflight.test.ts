import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ATTACKER, LEGIT, POLICIES, countRequests, credentialedReads, isSimple, makeSession, sharedCache } from "./cors-and-preflight.js";

describe("preflight", () => {
  it("treats safelisted GET and form POST as simple and everything else as preflighted", () => {
    expect(isSimple({ t: 0, method: "GET", url: "/a", headers: ["accept"] })).toBe(true);
    expect(isSimple({ t: 0, method: "POST", url: "/a", headers: ["content-type"], contentType: "text/plain" })).toBe(true);
    expect(isSimple({ t: 0, method: "POST", url: "/a", headers: ["content-type"], contentType: "application/json" })).toBe(false);
    expect(isSimple({ t: 0, method: "GET", url: "/a", headers: ["authorization"] })).toBe(false);
    expect(isSimple({ t: 0, method: "PATCH", url: "/a", headers: [] })).toBe(false);
  });

  it("property: a longer max-age never adds preflights and never goes below one per distinct URL", () => {
    for (let seed = 0; seed < 100; seed++) {
      const calls = makeSession(mulberry32(seed), 300, 600);
      const urls = new Set(calls.map((c) => c.url)).size;
      let prev = Infinity;
      for (const maxAge of [0, 5, 60, 600, 7_200]) {
        const { preflights, requests } = countRequests(calls, { maxAge, sameOrigin: false });
        if (preflights > prev || preflights < urls || requests !== calls.length + preflights) throw new Error(`seed ${seed} maxAge ${maxAge}`);
        prev = preflights;
      }
      expect(countRequests(calls, { maxAge: 7_200, sameOrigin: false }).preflights).toBe(urls);
      expect(countRequests(calls, { maxAge: 0, sameOrigin: true }).requests).toBe(300);
    }
  });
});

describe("origin checks", () => {
  it("only the exact allowlist rejects every attacker origin while keeping real ones", () => {
    expect(credentialedReads(POLICIES["exact allowlist"]!)).toEqual({ attacker: 0, legit: LEGIT.length });
    expect(credentialedReads(POLICIES["reflect any Origin"]!).attacker).toBe(ATTACKER.length);
    for (const allow of Object.values(POLICIES)) expect(credentialedReads(allow).legit).toBe(LEGIT.length);
  });

  it("property: Vary: Origin never serves a response to the wrong origin", () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(sharedCache(mulberry32(seed), 2_000, 30, true).blocked).toBe(0);
      expect(sharedCache(mulberry32(seed), 2_000, 30, false).blocked).toBeGreaterThan(0);
    }
  });
});
