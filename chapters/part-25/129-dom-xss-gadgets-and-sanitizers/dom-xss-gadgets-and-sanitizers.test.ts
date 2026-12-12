import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { KINDS, LIBRARIES, PIPELINES, POLLUTION, TT, attempts, payloads, pollute, sanitize, sinks, trustedTypes } from "./dom-xss-gadgets-and-sanitizers.js";

describe("DOM XSS gadgets and sanitizers", () => {
  it("lets through only the kinds a pipeline does not stop", () => {
    const one = KINDS.map((kind) => ({ kind, roll: 0.99 }));
    expect(PIPELINES.map((p) => sanitize(one, p).ran)).toEqual([6, 3, 3, 1, 2, 0]);
    expect(sanitize(one, PIPELINES[4]).byKind).toEqual([0, 0, 0, 0, 1, 1, 0]);
    expect(PIPELINES.map((p) => sanitize([], p, 100).anchorsBroken)).toEqual([0, 0, 0, 0, 0, 4]);
  });

  it("counts exploitable sinks and broken library features per control", () => {
    const base = { tainted: true, thirdParty: false, type: "html" as const, reached: true, linted: true, isNew: false, knownHost: true };
    const ss = [base, { ...base, thirdParty: true }, { ...base, reached: false, linted: false }, { ...base, isNew: true }, { ...base, tainted: false, thirdParty: true, type: "code" as const }, { ...base, tainted: false, thirdParty: true, type: "script-url" as const, knownHost: false }];
    expect(TT.map((t) => trustedTypes(ss, t))).toEqual([
      { exploitable: 1 + 1, broken: 0 },
      { exploitable: 2, broken: 0 },
      { exploitable: 4, broken: 0 },
      { exploitable: 0, broken: 2 },
    ]);
  });

  it("follows each pollution route past each defense", () => {
    const as = [{ route: "__proto__", gadget: true }, { route: "constructor", gadget: true }, { route: "second parser", gadget: false }] as const;
    expect(POLLUTION.map((p) => pollute([...as], p))).toEqual([
      { polluted: 3, xss: 2, librariesBroken: 0 },
      { polluted: 2, xss: 1, librariesBroken: 0 },
      { polluted: 1, xss: 0, librariesBroken: 0 },
      { polluted: 0, xss: 0, librariesBroken: LIBRARIES.patchPrototypesLate },
    ]);
  });

  it("property: stricter pipelines and defenses never let more through", () => {
    for (let seed = 0; seed < 5; seed++) {
      const ps = payloads(mulberry32(seed), 2_000);
      const sa = PIPELINES.map((p) => sanitize(ps, p).ran);
      expect(sa[1]!).toBeLessThanOrEqual(sa[0]!);
      expect(sa[3]!).toBeLessThanOrEqual(sa[1]!);
      expect(sa[5]).toBe(0);
      const ss = sinks(mulberry32(seed + 1), 300, 50);
      const tt = TT.map((t) => trustedTypes(ss, t).exploitable);
      expect(tt[3]).toBe(0);
      expect(Math.max(tt[0]!, tt[1]!)).toBeLessThanOrEqual(tt[2]!);
      const po = POLLUTION.map((p) => pollute(attempts(mulberry32(seed + 2), 1_000), p).xss);
      expect([...po].sort((a, b) => b - a)).toEqual(po);
    }
  });
});
