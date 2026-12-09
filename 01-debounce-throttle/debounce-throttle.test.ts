import { describe, expect, it } from "vitest";
import { fakeClock } from "../lib/clock.js";
import { debounce, throttle } from "./debounce-throttle.js";

describe("debounce", () => {
  it("invokes only with the last args after the quiet period", () => {
    const clock = fakeClock();
    const seen: number[] = [];
    const d = debounce((n: number) => seen.push(n), 100, clock);
    d(1);
    clock.advance(50);
    d(2);
    clock.advance(50);
    d(3);
    clock.advance(99);
    expect(seen).toEqual([]);
    clock.advance(1);
    expect(seen).toEqual([3]);
  });

  it("cancel prevents a pending call", () => {
    const clock = fakeClock();
    let n = 0;
    const d = debounce(() => n++, 50, clock);
    d();
    d.cancel();
    clock.advance(50);
    expect(n).toBe(0);
  });

  it("flush runs immediately with last args", () => {
    const clock = fakeClock();
    const seen: string[] = [];
    const d = debounce((s: string) => seen.push(s), 1000, clock);
    d("a");
    d.flush();
    expect(seen).toEqual(["a"]);
  });
});

describe("throttle", () => {
  it("does not invoke more often than waitMs for a steady stream", () => {
    const clock = fakeClock();
    let n = 0;
    const t = throttle(() => n++, 100, { leading: true, trailing: true }, clock);
    for (let i = 0; i < 10; i++) {
      t();
      clock.advance(10);
    }
    clock.advance(100);
    // 0..90 ms: about one leading + trailing at end of window(s)
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(3);
  });

  it("leading call fires on the first event", () => {
    const clock = fakeClock();
    let n = 0;
    const t = throttle(() => n++, 100, { leading: true, trailing: false }, clock);
    t();
    expect(n).toBe(1);
  });
});
