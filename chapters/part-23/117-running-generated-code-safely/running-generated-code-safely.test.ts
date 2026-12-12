import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ACCESS, RUN, WHERE, access, apps, run, where, type App } from "./running-generated-code-safely.js";

const app = (over: Partial<App>): App => ({ malicious: false, leaksBy: "fetch", runaway: false, frozenFor: 20, isolatingBrowser: true, wantsWrite: false, approves: false, ...over });

describe("running generated code safely", () => {
  it("lets code on the app's origin do everything, and stops only fetches with CSP", () => {
    const as = [app({ malicious: true }), app({ malicious: true, leaksBy: "navigation" }), app({})];
    expect(WHERE.map((w) => where(as, w).session)).toEqual([2, 2, 0, 0]);
    expect(WHERE.map((w) => where(as, w).sentOut)).toEqual([2, 2, 2, 1]);
  });

  it("freezes the app unless the code has its own thread and something stops it", () => {
    const as = [app({ runaway: true, frozenFor: 12 }), app({ runaway: true, isolatingBrowser: false, frozenFor: 30 }), app({})];
    expect(RUN.map((r) => run(as, r))).toEqual([
      { runaway: 2, frozen: 42, reloads: 2, stopped: 0 },
      { runaway: 2, frozen: 42, reloads: 2, stopped: 0 },
      { runaway: 2, frozen: 30, reloads: 1, stopped: 1 },
      { runaway: 2, frozen: 0, reloads: 0, stopped: 2 },
    ]);
  });

  it("exposes what the app was given and asks only when a save happens", () => {
    const as = [app({ malicious: true, leaksBy: "navigation", approves: true }), app({ wantsWrite: true }), app({})];
    expect(ACCESS.map((x) => access(as, x))).toEqual([
      { exposed: 5_000, unwanted: 1, blocked: 0, prompts: 0 },
      { exposed: 400, unwanted: 0, blocked: 1, prompts: 0 },
      { exposed: 40, unwanted: 0, blocked: 1, prompts: 0 },
      { exposed: 40, unwanted: 1, blocked: 0, prompts: 2 / 3 },
    ]);
  });

  it("property: each step down a table never makes things worse on its own measure", () => {
    for (let seed = 0; seed < 5; seed++) {
      const as = apps(mulberry32(seed), 3_000);
      const w = WHERE.map((x) => where(as, x));
      for (let i = 1; i < w.length; i++) expect(w[i]!.sentOut).toBeLessThanOrEqual(w[i - 1]!.sentOut);
      const r = RUN.map((x) => run(as, x));
      for (let i = 1; i < r.length; i++) expect(r[i]!.frozen).toBeLessThanOrEqual(r[i - 1]!.frozen);
      const a = ACCESS.map((x) => access(as, x));
      for (let i = 1; i < a.length; i++) expect(a[i]!.exposed).toBeLessThanOrEqual(a[i - 1]!.exposed);
      expect(a[3]!.unwanted).toBeLessThanOrEqual(a[0]!.unwanted);
      expect(a[3]!.blocked).toBe(0);
    }
  });
});
