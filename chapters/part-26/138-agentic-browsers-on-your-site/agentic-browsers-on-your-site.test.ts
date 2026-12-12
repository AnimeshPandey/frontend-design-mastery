import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DEFENSES, HYGIENE, POLICIES, attempts, defend, hygiene, liveShare, payloads, policy, succeeds, tasks, type Attempt } from "./agentic-browsers-on-your-site.js";

const at = (o: Partial<Attempt>): Attempt => ({ kind: "purchase", amount: 50, risky: false, agentAsks: false, userApproves: false, passkeyApproved: false, ...o });

describe("agentic browsers on your site", () => {
  it("strips hidden payloads, removes reported visible ones, and scans at post time", () => {
    const hidden = { hidden: true, views: 100, reportedAfter: 1, scanned: false };
    const shown = { hidden: false, views: 100, reportedAfter: 3, scanned: true };
    expect(HYGIENE.map((h) => liveShare(hidden, h))).toEqual([1, 0, 0, 0]);
    expect(HYGIENE.map((h) => liveShare(shown, h))).toEqual([1, 1, 0.1, 0]);
    expect(hygiene([hidden, shown], HYGIENE[2], [0.5])).toEqual({ reads: 10, hijacks: [5], held: 0 });
    expect(hygiene([], HYGIENE[3], [0.5]).held).toBe(400);
  });

  it("lets an agent click through in-page dialogs but not a passkey step-up", () => {
    expect(DEFENSES.map((d) => succeeds(at({ kind: "read" }), d))).toEqual([true, true, true, true]);
    expect(DEFENSES.map((d) => succeeds(at({ agentAsks: true }), d))).toEqual([false, false, false, false]);
    expect(DEFENSES.map((d) => succeeds(at({}), d))).toEqual([true, true, false, true]);
    expect(DEFENSES.map((d) => succeeds(at({ kind: "email", risky: true, agentAsks: true }), d))).toEqual([true, true, false, false]);
    expect(DEFENSES.map((d) => succeeds(at({ risky: true, passkeyApproved: true }), d))).toEqual([true, true, true, true]);
    expect(defend([at({ amount: 70 })], DEFENSES[0])).toEqual({ reads: 0, harmful: 1, lost: 70, prompts: 0 });
    expect(defend([], DEFENSES[2]).prompts).toBe(20.51);
  });

  it("stalls delegated risky tasks when the person is away, and blocking costs every detected agent", () => {
    const ts = [
      { kind: "purchase" as const, risky: true, present: false },
      { kind: "read" as const, risky: false, present: false },
    ];
    expect(POLICIES.map((p) => policy(ts, [], p).done)).toEqual([2, 1, 1, 1]);
  });

  it("property: hygiene never adds reads, dialogs never help, and step-up on everything stops the most", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const ps = payloads(mulberry32(seed), 60);
      const reads = HYGIENE.map((h) => hygiene(ps, h, [0.1]).reads);
      for (let i = 1; i < reads.length; i++) expect(reads[i]).toBeLessThanOrEqual(reads[i - 1]!);
      const as = attempts(mulberry32(seed + 1), 800);
      const d = DEFENSES.map((x) => defend(as, x));
      expect(d[1]).toEqual(d[0]);
      expect(d[2]!.harmful).toBeLessThanOrEqual(d[3]!.harmful);
      expect(d[3]!.harmful).toBeLessThanOrEqual(d[0]!.harmful);
      expect(new Set(d.map((x) => x.reads)).size).toBe(1);
      const ts = tasks(mulberry32(seed + 2), 500);
      const p = POLICIES.map((x) => policy(ts, as, x));
      expect(p[1]!.done).toBeLessThan(p[0]!.done);
      expect(p[2]!.harmful).toBeLessThan(p[1]!.harmful);
    }
  });
});
