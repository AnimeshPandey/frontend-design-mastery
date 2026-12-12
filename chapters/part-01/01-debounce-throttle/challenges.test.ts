/**
 * Challenges for chapter 01. Run with:
 *   npx vitest run --config vitest.challenges.config.ts 01-debounce-throttle
 *
 * These fail until you extend debounce-throttle.ts.
 */
import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { debounce } from "./debounce-throttle.js";

describe("Challenge 1 — debounce maxWait", () => {
  it("fires by maxWait even if events never pause", () => {
    const clock = fakeClock();
    let n = 0;
    // Hint: add optional 4th arg { maxWait }. See README Challenges.
    // @ts-expect-error challenge API not on main yet
    const d = debounce(() => n++, 200, clock, { maxWait: 500 });
    for (let i = 0; i < 20; i++) {
      d();
      clock.advance(50);
    }
    expect(n).toBeGreaterThanOrEqual(1);
  });
});

describe("Challenge 2 — leading-edge debounce (immediate)", () => {
  it("fires on the first call, then waits for quiet time", () => {
    const clock = fakeClock();
    const seen: number[] = [];
    // @ts-expect-error challenge API
    const d = debounce((x: number) => seen.push(x), 100, clock, { immediate: true });
    d(1);
    expect(seen).toEqual([1]);
    d(2);
    clock.advance(100);
    expect(seen).toEqual([1]);
    d(3);
    expect(seen).toEqual([1, 3]);
  });
});
