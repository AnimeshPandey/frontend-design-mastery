import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, REMOTE, SERVING, check, malicious, remote, runs, serving, uploads, views, type Malicious } from "./hosting-untrusted-content.js";

const m = (kind: Malicious["kind"], goal: Malicious["goal"] = "app", missed = false): Malicious => ({ kind, goal, missed });

describe("hosting untrusted content", () => {
  it("runs uploaded script only where the headers let it", () => {
    expect(SERVING.map((s) => [runs(m("html"), s), runs(m("svg"), s), runs(m("sniff"), s), runs(m("sniff", "app", true), s)])).toEqual([
      [true, true, true, true],
      [false, true, false, true],
      [false, false, false, true],
      [true, true, false, true],
      [true, true, false, true],
      [false, false, false, true],
    ]);
  });

  it("limits what running script can reach by where it is served", () => {
    const ms = [m("svg"), m("svg", "files")];
    expect(SERVING.map((s) => serving(ms, s, 5))).toEqual([
      { app: 2, sameSite: 0, files: 0, brokenPreviews: 0 },
      { app: 2, sameSite: 0, files: 0, brokenPreviews: 5 },
      { app: 0, sameSite: 0, files: 0, brokenPreviews: 5 },
      { app: 0, sameSite: 1, files: 1, brokenPreviews: 0 },
      { app: 0, sameSite: 0, files: 1, brokenPreviews: 0 },
      { app: 0, sameSite: 0, files: 0, brokenPreviews: 0 },
    ]);
  });

  it("re-encoding strips locations and must apply the orientation first", () => {
    const us = [
      { kind: "photo", gps: true, rotated: true, survives: false },
      { kind: "heic-named-jpg", gps: false, rotated: false, survives: false },
      { kind: "disguised", gps: false, rotated: false, survives: false },
      { kind: "polyglot", gps: false, rotated: false, survives: false },
    ] as const;
    expect(CHECKS.map((c) => check([...us], c))).toEqual([
      { accepted: 2, gps: 1, rejected: 0, sideways: 0 },
      { accepted: 1, gps: 1, rejected: 1, sideways: 0 },
      { accepted: 0, gps: 0, rejected: 0, sideways: 1 },
      { accepted: 0, gps: 0, rejected: 0, sideways: 0 },
    ]);
  });

  it("property: each step down the serving table never lets more script reach the app or other files", () => {
    for (let seed = 0; seed < 5; seed++) {
      const se = SERVING.map((s) => serving(malicious(mulberry32(seed), 3_000), s, 100));
      for (let i = 1; i < se.length; i++) expect(se[i]!.app).toBeLessThanOrEqual(se[i - 1]!.app);
      expect(se[5]!.app + se[5]!.sameSite + se[5]!.files).toBe(0);
      expect(se[4]!.files).toBe(se[3]!.files);
      const ch = CHECKS.map((c) => check(uploads(mulberry32(seed), 20_000), c));
      expect(ch[3]!.accepted).toBeLessThanOrEqual(ch[1]!.accepted);
      expect(ch[3]!.gps + ch[3]!.sideways).toBe(0);
      const re = REMOTE.map((r) => remote(views(mulberry32(seed), 5_000), r));
      expect(re.slice(1).every((r) => r.ips === 0)).toBe(true);
      expect(re[3]!.opens).toBeLessThanOrEqual(re[1]!.opens);
    }
  });
});
