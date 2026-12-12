import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CLASSES, PLANS, TLS, TOKENS, b64, exposed, handshakes, harvest, quantumYears, tokenBytes, tokens } from "./post-quantum-cryptography-for-web-apps.js";

describe("post-quantum cryptography for web apps", () => {
  it("counts records sent on a classical hop that are still secret when the quantum computer arrives", () => {
    const messages = CLASSES[2];
    expect(PLANS.map((p) => Math.round(exposed(messages, p, 12)))).toEqual([100_000 * (1 + 5 * 0.2), 100_000 * 6 * 0.2, 0, 0]);
    expect(Math.round(exposed(messages, PLANS[2], 11))).toBe(0);
    expect(Math.round(exposed(CLASSES[3], PLANS[2], 12))).toBe(10_000 * 0.2);
    expect(exposed(messages, PLANS[0], 20)).toBe(0);
    expect(exposed(CLASSES[0], PLANS[0], 2)).toBeCloseTo(1_000_000 * (2 + 1 / 365), 6);
  });

  it("charges key shares on every handshake and certificates only on full ones", () => {
    expect(TLS.map((t) => t.bytes)).toEqual([0, 2272, 11_272, 11_272]);
    const full = handshakes(mulberry32(1), 1_000, TLS[2]);
    const reuse = handshakes(mulberry32(1), 1_000, TLS[3]);
    expect(full.kb).toBe(11.3);
    expect(reuse.kb).toBeLessThan(full.kb);
    expect(handshakes(mulberry32(1), 10, TLS[0])).toEqual({ kb: 0, meanMs: 0, p95Ms: 0 });
  });

  it("sizes tokens in base64url and splits values past the cookie limit", () => {
    expect([0, 1, 2, 3, 4, 32, 64].map(b64)).toEqual([0, 2, 3, 4, 6, 43, 86]);
    expect(TOKENS.map(tokenBytes)).toEqual([36 + 1 + 400 + 1 + 86, 42 + 1 + 400 + 1 + 3227, 42 + 1 + 400 + 1 + 4412, 43, 36 + 1 + 400 + 1 + 43]);
    expect(TOKENS.map((t) => tokens(mulberry32(2), 10, t).cookies)).toEqual([1, 1, 2, 1, 1]);
  });

  it("property: each plan exposes no more than the one before it, and bigger tokens upload more", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const qs = quantumYears(mulberry32(seed), 300);
      const h = PLANS.map((p) => harvest(qs, p));
      for (let i = 1; i < h.length; i++) for (let c = 0; c < CLASSES.length; c++) expect(h[i]![c]).toBeLessThanOrEqual(h[i - 1]![c]!);
      const t = TOKENS.map((x) => tokens(mulberry32(seed), 200, x).gbPerMillion);
      expect(t[3]).toBeLessThan(t[4]!);
      expect(t[4]).toBeLessThan(t[0]!);
      expect(t[0]).toBeLessThan(t[1]!);
      expect(t[1]).toBeLessThan(t[2]!);
    }
  });
});
