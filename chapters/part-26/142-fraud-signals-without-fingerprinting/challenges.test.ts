import { describe, expect, it } from "vitest";

describe("Challenge 1: a sliding-window rate limiter per key", () => {
  it("allows up to the limit inside the window and counts only allowed hits", async () => {
    // @ts-expect-error challenge
    const { slidingLimiter } = await import("./fraud-signals-without-fingerprinting.js");
    const l = slidingLimiter(3, 1_000);
    expect([0, 100, 200, 300].map((t) => l.hit("card:4111", t))).toEqual([true, true, true, false]);
    expect(l.hit("card:4111", 1_000)).toBe(true);
    expect(l.hit("card:4111", 1_001)).toBe(false);
    expect(l.hit("card:4111", 1_100)).toBe(true);
  });

  it("keeps keys apart and rejects time going backwards", async () => {
    // @ts-expect-error challenge
    const { slidingLimiter } = await import("./fraud-signals-without-fingerprinting.js");
    const l = slidingLimiter(1, 60_000);
    expect(l.hit("ip:1", 0)).toBe(true);
    expect(l.hit("ip:2", 0)).toBe(true);
    expect(l.hit("ip:1", 59_999)).toBe(false);
    expect(l.hit("ip:1", 60_000)).toBe(true);
    expect(() => l.hit("ip:2", -1)).toThrow(/backwards/);
  });
});

describe("Challenge 2: turn first-party signals into an action", () => {
  const weights = { "new account": 2, "card country mismatch": 3, "many cards on one account": 4, "private state token": -3, "passkey on file": -2 };
  const bands = { stepUp: 4, block: 7 };

  it("sums the weights of present signals and picks a band, listing the reasons", async () => {
    // @ts-expect-error challenge
    const { riskAction } = await import("./fraud-signals-without-fingerprinting.js");
    expect(riskAction({ "new account": true, "card country mismatch": true }, weights, bands)).toEqual({ score: 5, action: "step up", reasons: ["card country mismatch", "new account"] });
    expect(riskAction({ "new account": true, "card country mismatch": true, "many cards on one account": true }, weights, bands)).toEqual({
      score: 9,
      action: "block",
      reasons: ["many cards on one account", "card country mismatch", "new account"],
    });
    expect(riskAction({ "new account": true, "card country mismatch": true, "private state token": true }, weights, bands)).toEqual({ score: 2, action: "allow", reasons: ["card country mismatch", "new account"] });
  });

  it("ignores absent signals, breaks reason ties by name, and rejects unknown ones", async () => {
    // @ts-expect-error challenge
    const { riskAction } = await import("./fraud-signals-without-fingerprinting.js");
    expect(riskAction({ "new account": false }, weights, bands)).toEqual({ score: 0, action: "allow", reasons: [] });
    expect(riskAction({ b: true, a: true }, { a: 2, b: 2 }, { stepUp: 4, block: 5 })).toEqual({ score: 4, action: "step up", reasons: ["a", "b"] });
    expect(() => riskAction({ "new acount": true }, weights, bands)).toThrow(/new acount/);
  });
});
