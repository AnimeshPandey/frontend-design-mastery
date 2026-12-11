import { describe, expect, it } from "vitest";

const pairs = (worse: number, better: number, same: number) => ({
  old: [...Array(worse).fill(true), ...Array(better).fill(false), ...Array(same).fill(true)] as boolean[],
  now: [...Array(worse).fill(false), ...Array(better).fill(true), ...Array(same).fill(true)] as boolean[],
});

describe("Challenge 1 — gate a change on a paired comparison", () => {
  it("ships, holds or rejects on the 95% interval of the paired difference", async () => {
    // @ts-expect-error challenge
    const { gate } = await import("./releasing-prompt-and-model-changes.js");
    const up = pairs(2, 12, 86);
    const r = gate(up.old, up.now);
    expect(r.n).toBe(100);
    expect(r.diff).toBeCloseTo(0.1);
    expect(r.low).toBeCloseTo(0.1 - (1.96 * Math.sqrt(13)) / 100);
    expect(r.high).toBeCloseTo(0.1 + (1.96 * Math.sqrt(13)) / 100);
    expect(r.decision).toBe("ship");
    const flat = pairs(5, 5, 90);
    expect(gate(flat.old, flat.now).decision).toBe("hold");
    expect(gate(flat.old, flat.now, { margin: 0.07 }).decision).toBe("ship");
    const down = pairs(15, 3, 82);
    expect(gate(down.old, down.now).decision).toBe("reject");
    expect(gate(down.old, down.now, { z: 4 }).decision).toBe("hold");
  });

  it("rejects a change that hurts a large enough slice even when the total improves", async () => {
    // @ts-expect-error challenge
    const { gate } = await import("./releasing-prompt-and-model-changes.js");
    const en = pairs(2, 12, 86);
    const es = pairs(8, 0, 32);
    const old = [...en.old, ...es.old];
    const now = [...en.now, ...es.now];
    const slices = [...Array(100).fill("en"), ...Array(40).fill("es")];
    const r = gate(old, now, { slices });
    expect(r).toMatchObject({ n: 140, decision: "reject", failingSlice: "es" });
    expect(r.diff).toBeCloseTo(2 / 140);
    expect(gate(old, now, { slices, minSlice: 50 })).not.toHaveProperty("failingSlice");
    expect(gate(old, now, { slices, minSlice: 50 }).decision).toBe("hold");
    expect(() => gate([true], [true, false])).toThrow(RangeError);
    expect(() => gate([], [])).toThrow(RangeError);
    expect(() => gate(old, now, { slices: ["en"] })).toThrow(RangeError);
  });
});

describe("Challenge 2 — measure how well a judge agrees with people", () => {
  it("computes agreement, Cohen's kappa and the confusion table", async () => {
    // @ts-expect-error challenge
    const { judgeAgreement } = await import("./releasing-prompt-and-model-changes.js");
    const human = [...Array(25).fill("yes"), ...Array(25).fill("no")];
    const judge = [...Array(20).fill("yes"), ...Array(5).fill("no"), ...Array(10).fill("yes"), ...Array(15).fill("no")];
    expect(judgeAgreement(human, judge)).toEqual({
      n: 50,
      skipped: 0,
      agreement: 0.7,
      kappa: expect.closeTo(0.4, 10),
      confusion: { no: { no: 15, yes: 10 }, yes: { no: 5, yes: 20 } },
    });
    const three = judgeAgreement(["a", "a", "b", "b", "c", "c"], ["a", "b", "b", "b", "c", "a"]);
    expect(three.kappa).toBeCloseTo(0.5);
    expect(three.confusion).toEqual({ a: { a: 1, b: 1, c: 0 }, b: { a: 0, b: 2, c: 0 }, c: { a: 1, b: 0, c: 1 } });
  });

  it("skips unlabelled pairs, shows that agreement alone flatters an always-pass judge, and rejects bad input", async () => {
    // @ts-expect-error challenge
    const { judgeAgreement } = await import("./releasing-prompt-and-model-changes.js");
    const human = [...Array(85).fill("pass"), ...Array(15).fill("fail")];
    const always = judgeAgreement(human, Array(100).fill("pass"));
    expect(always.agreement).toBeCloseTo(0.85);
    expect(always.kappa).toBeCloseTo(0);
    expect(judgeAgreement(["pass", null, "fail", "pass"], ["pass", "fail", null, "pass"])).toMatchObject({ n: 2, skipped: 2, agreement: 1, kappa: 1 });
    expect(() => judgeAgreement(["pass"], [])).toThrow(RangeError);
    expect(() => judgeAgreement([null], ["pass"])).toThrow(RangeError);
  });
});
