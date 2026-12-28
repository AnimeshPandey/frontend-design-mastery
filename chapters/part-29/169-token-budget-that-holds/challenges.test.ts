import { describe, expect, it } from "vitest";

describe("Challenge 1: no one user takes the whole budget", () => {
  it("refuses past a user's share while others still get in", async () => {
    // @ts-expect-error challenge
    const { createSharedBudget } = await import("./token-budget-that-holds.js");
    const b = createSharedBudget(1000, 400, { holdSeconds: 30, onExpiry: "release" });
    expect(b.start("a1", "ana", 300, 0)).toBe(true);
    expect(b.start("a2", "ana", 300, 0)).toBe(false);
    expect(b.start("b1", "ben", 300, 0)).toBe(true);
    b.finish("a1", 100);
    expect(b.start("a3", "ana", 300, 1)).toBe(true);
    expect(b.start("a4", "ana", 1, 1)).toBe(false);
    b.cancel("a3");
    expect(b.start("a5", "ana", 300, 1)).toBe(true);
    expect(b.start("c1", "cal", 400, 1)).toBe(false);
  });
});

describe("Challenge 2: hold less than the maximum, on evidence", () => {
  it("uses the 95th percentile of past output once there is enough of it", async () => {
    // @ts-expect-error challenge
    const { estimateHold } = await import("./token-budget-that-holds.js");
    const past = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(estimateHold(500, past, 1000)).toBe(595);
    expect(estimateHold(500, past.slice(0, 19), 1000)).toBe(1500);
    expect(estimateHold(500, Array(20).fill(4000), 1000)).toBe(1500);
  });
});
