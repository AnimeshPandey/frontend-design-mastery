import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { LABEL, MARK, SHOW, documents, images, label, mark, recoverable, show, uploads, type Image, type Para, type Upload } from "./ai-disclosure-and-content-provenance.js";

const img = (over: Partial<Image>): Image => ({ path: "site", platformKeeps: false, editorKeeps: false, wm: 0.5, ...over });
const para = (over: Partial<Para>): Para => ({ aiChars: 0, humanChars: 600, pastedAi: false, lastBy: "human", docHasAi: true, ...over });

describe("AI disclosure and content provenance", () => {
  it("keeps provenance only where the manifest or the watermark survives", () => {
    expect(MARK.map((m) => recoverable(img({}), m))).toEqual([true, false, true, true]);
    expect(MARK.map((m) => recoverable(img({ path: "platform", platformKeeps: true }), m))).toEqual([false, false, true, true]);
    expect(MARK.map((m) => recoverable(img({ path: "screenshot", wm: 0.95 }), m))).toEqual([false, false, false, false]);
    expect(MARK.map((m) => recoverable(img({ path: "edit", wm: 0.2 }), m))).toEqual([false, false, false, true]);
  });

  it("labels by share of AI characters, and misses only text pasted from elsewhere", () => {
    const ps = [
      para({}),
      para({ aiChars: 100, humanChars: 500, lastBy: "ai" }),
      para({ aiChars: 400, humanChars: 200, lastBy: "human" }),
      para({ pastedAi: true }),
    ];
    expect(LABEL.map((l) => label(ps, l))).toEqual([
      { over: 500, under: 0, pasted: 0 },
      { over: 250, under: 500, pasted: 250 },
      { over: 0, under: 250, pasted: 250 },
    ]);
  });

  it("badges only valid, trusted credentials and never turns a missing one into 'not AI'", () => {
    const us: Upload[] = [
      { manifest: "none", ai: true, claimsAi: false },
      { manifest: "copied", ai: true, claimsAi: false },
      { manifest: "untrusted", ai: false, claimsAi: false },
      { manifest: "valid", ai: true, claimsAi: true },
    ];
    expect(SHOW.map((s) => show(us, s))).toEqual([
      { badgedBroken: 1, badgedUntrusted: 1, aiAsNotAi: 2 },
      { badgedBroken: 0, badgedUntrusted: 1, aiAsNotAi: 2 },
      { badgedBroken: 0, badgedUntrusted: 0, aiAsNotAi: 2 },
      { badgedBroken: 0, badgedUntrusted: 0, aiAsNotAi: 0 },
    ]);
  });

  it("property: each step down a table recovers more and mislabels less", () => {
    for (let seed = 0; seed < 5; seed++) {
      const is = images(mulberry32(seed), 2_000);
      const m = MARK.map((x) => mark(is, x).overall);
      expect(m[3]!).toBeGreaterThanOrEqual(m[2]!);
      expect(m[2]!).toBeGreaterThanOrEqual(m[1]!);
      const l = LABEL.map((x) => label(documents(mulberry32(seed + 1), 100), x));
      expect(l[2]!.over).toBe(0);
      expect(l[2]!.under).toBe(l[2]!.pasted);
      const s = SHOW.map((x) => show(uploads(mulberry32(seed + 2), 2_000), x));
      expect(s[2]!.badgedBroken + s[2]!.badgedUntrusted).toBe(0);
      expect(s[3]!.aiAsNotAi).toBe(0);
    }
  });
});
