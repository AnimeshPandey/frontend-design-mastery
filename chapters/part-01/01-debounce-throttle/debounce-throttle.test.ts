import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { AUTOSAVE, autosave, debounce, throttle } from "./debounce-throttle.js";
import { mulberry32 } from "../../../lib/rng.js";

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

describe("property: random bursts", () => {
  it("debounce fires once per burst with the burst's last argument; throttle never fires twice within waitMs", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const wait = rng.int(10, 100);
      const gaps = Array.from({ length: rng.int(1, 40) }, () => rng.int(0, 2 * wait));
      const dClock = fakeClock();
      const debounced: number[] = [];
      const d = debounce((n: number) => debounced.push(n), wait, dClock);
      const tClock = fakeClock();
      const throttled: number[] = [];
      const t = throttle(() => throttled.push(tClock.now()), wait, {}, tClock);
      const expected: number[] = [];
      gaps.forEach((gap, i) => {
        if (i > 0 && gap >= wait) expected.push(i - 1);
        dClock.advance(gap);
        tClock.advance(gap);
        d(i);
        t();
      });
      expected.push(gaps.length - 1);
      dClock.advance(wait);
      tClock.advance(wait);
      expect(debounced).toEqual(expected);
      for (let k = 1; k < throttled.length; k++) expect(throttled[k]! - throttled[k - 1]!).toBeGreaterThanOrEqual(wait);
    }
  });
});

describe("autosave", () => {
  it("trades saves against keys lost at a crash", () => {
    const keys = [0, 100, 200, 2_000, 2_100];
    expect(AUTOSAVE.map((a) => autosave(keys, a))).toEqual([
      { saves: 5, meanLost: 0, worstLost: 0 },
      { saves: 2, meanLost: 1.6, worstLost: 3 },
      { saves: 1, meanLost: 3, worstLost: 5 },
      { saves: 2, meanLost: 2, worstLost: 4 },
    ]);
  });
});
