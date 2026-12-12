import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { mulberry32 } from "../../../lib/rng.js";
import { greedy, testDurations } from "./testing-architecture.js";

describe("Challenge 1 — longest-processing-time sharding", () => {
  it("assigns every test once and stays within 4/3 of the lower bound", async () => {
    // @ts-expect-error challenge
    const { lpt } = await import("./testing-architecture.js");
    expect(lpt([5, 4, 3, 3, 3], 2)).toEqual([[0, 3], [1, 2, 4]]);
    for (let seed = 1; seed <= 10; seed++) {
      const d = testDurations(mulberry32(seed));
      const shards: number[][] = lpt(d, 8);
      expect(shards.flat().sort((a, b) => a - b)).toEqual(d.map((_, i) => i));
      const loads = shards.map((s) => s.reduce((sum, i) => sum + d[i]!, 0));
      const bound = Math.max(d.reduce((a, b) => a + b, 0) / 8, Math.max(...d));
      expect(Math.max(...loads)).toBeLessThanOrEqual((4 / 3) * bound);
      expect(Math.max(...loads)).toBeLessThanOrEqual(Math.max(...greedy(d, 8)));
    }
  });
});

describe("Challenge 2 — quarantine with expiry", () => {
  it("quarantines after repeated flakes and returns the test to blocking when quarantine expires", async () => {
    // @ts-expect-error challenge
    const { createQuarantine } = await import("./testing-architecture.js");
    const DAY = 86_400_000;
    const clock = fakeClock();
    const q = createQuarantine({ clock, threshold: 2, windowMs: 7 * DAY, expiresMs: 14 * DAY });
    q.recordFlake("checkout.spec");
    expect(q.isQuarantined("checkout.spec")).toBe(false);
    clock.advance(8 * DAY);
    q.recordFlake("checkout.spec");
    expect(q.isQuarantined("checkout.spec")).toBe(false);
    q.recordFlake("checkout.spec");
    expect(q.isQuarantined("checkout.spec")).toBe(true);
    expect(q.blocking(["checkout.spec", "cart.spec"])).toEqual(["cart.spec"]);
    clock.advance(14 * DAY);
    expect(q.isQuarantined("checkout.spec")).toBe(false);
    expect(q.expired()).toEqual(["checkout.spec"]);
    expect(q.blocking(["checkout.spec"])).toEqual(["checkout.spec"]);
  });
});
