import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ADMIT, DRIVE, EXPOSE, admits, admitting, drive, expose, tasks, traffic, type Traffic } from "./apps-that-agents-can-use.js";

const req = (t: Partial<Traffic>): Traffic => ({ kind: "agent", signs: true, listedIp: true, delay: 30, samePath: false, ...t });

describe("apps that agents can use", () => {
  it("completes every task when every step succeeds, and none when unnamed steps always fail twice", () => {
    const ts = [{ steps: [false, true, false], calls: 2 }];
    expect(drive(mulberry32(1), ts, { ...DRIVE[2], ok: 1, unnamedOk: 1 })).toMatchObject({ done: 1, steps: 3 });
    expect(drive(mulberry32(1), ts, { ...DRIVE[1], ok: 1, unnamedOk: 0 })).toMatchObject({ done: 0, steps: 3 });
    expect(drive(mulberry32(1), ts, { ...DRIVE[3], ok: 1 })).toMatchObject({ done: 1, steps: 2 });
  });

  it("lets a spoofer in by User-Agent only, and a replay only while its signature covers the request", () => {
    const spoof = req({ kind: "spoofer", signs: false, listedIp: false });
    expect(ADMIT.map((a) => admits(spoof, a))).toEqual([true, false, false, false]);
    const replay = req({ kind: "replay", listedIp: false, delay: 3_600 });
    expect(ADMIT.map((a) => admits(replay, a))).toEqual([true, false, true, false]);
    expect(admits(req({ kind: "replay", delay: 30, samePath: true }), ADMIT[3])).toBe(true);
    expect(admits(req({ signs: false }), ADMIT[2])).toBe(false);
  });

  it("refuses calls only when tools ignore permissions, and asks before irreversible ones only when marked", () => {
    const ts = tasks(mulberry32(2), 400);
    const [all, , , marked] = EXPOSE.map((e) => expose(mulberry32(3), ts, e));
    expect(all!.refusedPer1000).toBeGreaterThan(0);
    expect(marked!.refusedPer1000).toBe(0);
    expect(marked!.unaskedPer1000).toBe(0);
    expect(marked!.schemaTokens).toBeLessThan(all!.schemaTokens);
  });

  it("property: naming every control never completes fewer tasks, and each stricter check lets in no more bad requests", () => {
    for (let seed = 0; seed < 5; seed++) {
      const ts = tasks(mulberry32(seed), 300);
      const [, unnamed, named, tools] = DRIVE.map((d) => drive(mulberry32(seed + 7), ts, d));
      expect(named!.done).toBeGreaterThanOrEqual(unnamed!.done);
      expect(tools!.steps).toBeLessThan(named!.steps);
      const tr = traffic(mulberry32(seed + 1), 2_000);
      const r = ADMIT.map((a) => admitting(tr, a));
      expect(r[0]!.letThrough).toBe(r[0]!.of);
      expect(r[3]!.letThrough).toBeLessThanOrEqual(r[2]!.letThrough);
      expect(r[2]!.letThrough).toBeLessThanOrEqual(r[0]!.letThrough);
      expect(r[3]!.blocked).toBe(r[2]!.blocked);
    }
  });
});
