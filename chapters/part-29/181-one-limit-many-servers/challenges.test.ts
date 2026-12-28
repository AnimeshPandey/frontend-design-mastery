import { describe, expect, it } from "vitest";

describe("Challenge 1: two counters instead of a log", () => {
  it("weights the previous window by the share of it still in view", async () => {
    // @ts-expect-error challenge
    const { allowsSliding } = await import("./one-limit-many-servers.js");
    const at = (previous: number, current: number, elapsed: number) => allowsSliding({ previous, current, elapsed, max: 10, windowSeconds: 10 });
    expect(at(10, 0, 0)).toBe(false);
    expect(at(10, 0, 1)).toBe(true); // 9 so far
    expect(at(10, 1, 1)).toBe(false); // 9 + 1 = 10
    expect(at(10, 4, 5)).toBe(true); // 5 + 4
    expect(at(0, 9, 9)).toBe(true);
    expect(at(0, 10, 9)).toBe(false);
  });
});

describe("Challenge 2: when to come back", () => {
  it("gives the whole seconds until the bucket holds one token", async () => {
    // @ts-expect-error challenge
    const { retryAfter } = await import("./one-limit-many-servers.js");
    const after = (tokens: number) => retryAfter({ tokens, max: 10, windowSeconds: 60 });
    expect(after(1)).toBe(0);
    expect(after(7.5)).toBe(0);
    expect(after(0)).toBe(6);
    expect(after(0.5)).toBe(3);
    expect(after(0.9)).toBe(1);
  });
});
