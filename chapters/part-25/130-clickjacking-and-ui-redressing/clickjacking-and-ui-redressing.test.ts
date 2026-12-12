import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { EMBED, FRAMING, GESTURE, attacks, embed, embedClicks, framing, gesture, people } from "./clickjacking-and-ui-redressing.js";

describe("clickjacking and UI redressing", () => {
  it("stops framed attacks with frame-ancestors and the swap only with a gesture check", () => {
    const as = [{ kind: "scripted frame", lands: true }, { kind: "sandboxed frame", lands: true }, { kind: "double-click swap", lands: true }, { kind: "double-click swap", lands: false }] as const;
    expect(FRAMING.map((f) => framing([...as], f).hijacked)).toEqual([3, 2, 1, 1, 0]);
  });

  it("trades hijacked embedded clicks against popups people abandon", () => {
    const c = { malicious: false, supported: true, effects: false, abandons: true };
    const cs = [c, { ...c, malicious: true }, { ...c, malicious: true, supported: false }, { ...c, effects: true }];
    expect(EMBED.map((e) => embed(cs, e))).toEqual([
      { hijacked: 2, lost: 0, popups: 0 },
      { hijacked: 0, lost: 2, popups: 4 },
      { hijacked: 1, lost: 1, popups: 2 },
      { hijacked: 0, lost: 1, popups: 3 },
    ]);
  });

  it("locks out assistive technology only when buttons are disabled", () => {
    const ps = [{ input: "assistive" }, { input: "mouse" }, { input: "touch" }] as const;
    expect(GESTURE.map((g) => gesture([...ps], 5, g))).toEqual([
      { hijacked: 5, lockedOut: 0, extraSteps: 0 },
      { hijacked: 0, lockedOut: 1, extraSteps: 0 },
      { hijacked: 0, lockedOut: 0, extraSteps: 1 },
      { hijacked: 0, lockedOut: 0, extraSteps: 3 },
    ]);
  });

  it("property: each framing defense stops at least what the one before it did, and popups never let a click through", () => {
    for (let seed = 0; seed < 5; seed++) {
      const fr = FRAMING.map((f) => framing(attacks(mulberry32(seed), 2_000), f).hijacked);
      expect([...fr].sort((a, b) => b - a)).toEqual(fr);
      const cs = embedClicks(mulberry32(seed + 1), 5_000);
      expect(embed(cs, EMBED[1]).hijacked + embed(cs, EMBED[3]).hijacked).toBe(0);
      expect(embed(cs, EMBED[3]).lost).toBeLessThan(embed(cs, EMBED[1]).lost);
      expect(gesture(people(mulberry32(seed + 2), 1_000), 10, GESTURE[2]).lockedOut).toBe(0);
    }
  });
});
