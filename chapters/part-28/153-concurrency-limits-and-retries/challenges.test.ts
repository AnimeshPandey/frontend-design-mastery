import { describe, expect, it } from "vitest";

describe("Challenge 1: mapLimitSettled", () => {
  it("runs every item, keeps the limit and reports each outcome in order", async () => {
    // @ts-expect-error challenge
    const { mapLimitSettled } = await import("./concurrency-limits-and-retries.js");
    let active = 0;
    let peak = 0;
    const out = await mapLimitSettled([1, 2, 3, 4, 5], 2, async (n: number) => {
      peak = Math.max(peak, ++active);
      await null;
      active--;
      if (n % 2 === 0) throw `no ${n}`;
      return n * 10;
    });
    expect(peak).toBe(2);
    expect(out).toEqual([
      { status: "fulfilled", value: 10 },
      { status: "rejected", reason: "no 2" },
      { status: "fulfilled", value: 30 },
      { status: "rejected", reason: "no 4" },
      { status: "fulfilled", value: 50 },
    ]);
  });
});

describe("Challenge 2: retryWithin", () => {
  async function attempts(budget: number) {
    // @ts-expect-error challenge
    const { retryWithin, createClock } = await import("./concurrency-limits-and-retries.js");
    const clock = createClock();
    const at: number[] = [];
    let failure = "";
    retryWithin(
      async () => {
        at.push(clock.now());
        throw new Error("down");
      },
      { budget, base: 100, cap: 10_000, random: () => 1, now: clock.now, sleep: clock.sleep },
    ).catch((error: Error) => (failure = error.message));
    await clock.run();
    return { at, failure };
  }

  it("never starts a wait that would end after the budget", async () => {
    expect(await attempts(700)).toEqual({ at: [0, 100, 300, 700], failure: "down" });
    expect(await attempts(699)).toEqual({ at: [0, 100, 300], failure: "down" });
    expect(await attempts(0)).toEqual({ at: [0], failure: "down" });
  });
});
