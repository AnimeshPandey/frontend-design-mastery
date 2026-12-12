import { describe, expect, it } from "vitest";
import { ANNOUNCERS, announceRun, createFocusTrap, createLiveRegion } from "./accessible-patterns.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("FocusTrap", () => {
  it("keeps focus inside the trap while active", () => {
    const trap = createFocusTrap();
    const ids = ["a", "b", "c"];
    trap.open(ids, "opener");
    for (let i = 0; i < 10; i++) {
      trap.tab();
      expect(ids).toContain(trap.focusId);
    }
    expect(trap.active).toBe(true);
  });

  it("restores the exact opener id on close", () => {
    const trap = createFocusTrap();
    trap.open(["ok"], "launch");
    expect(trap.close()).toBe("launch");
    expect(trap.active).toBe(false);
  });
});

describe("LiveRegion", () => {
  it("records polite announcements in order", () => {
    const live = createLiveRegion("polite");
    live.announce("one");
    live.announce("two");
    expect([...live.log]).toEqual(["one", "two"]);
  });
});

describe("property: focus never leaves the trap", () => {
  it("for random Tab and Shift+Tab presses, focus stays inside, follows modular order, and returns to the opener", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const ids = Array.from({ length: rng.int(1, 8) }, (_, i) => `f${i}`);
      const trap = createFocusTrap();
      trap.open(ids, "opener");
      let index = 0;
      for (let k = rng.int(0, 40); k > 0; k--) {
        const back = rng.next() < 0.5;
        trap.tab(back);
        index = (index + (back ? -1 : 1) + ids.length) % ids.length;
        expect(trap.focusId).toBe(ids[index]);
      }
      expect(trap.close()).toBe("opener");
      expect(trap.focusId).toBe("opener");
      const region = createLiveRegion();
      const messages = Array.from({ length: rng.int(0, 6) }, () => (rng.next() < 0.3 ? "" : `m${rng.int(0, 9)}`));
      for (const m of messages) region.announce(m);
      expect(region.log).toEqual(messages.filter(Boolean));
    }
  });
});

describe("announceRun", () => {
  it("trades speech time, delay and dropped events across announcing strategies", () => {
    expect(ANNOUNCERS.map((a) => announceRun([0, 500, 900, 5000], a))).toEqual([
      { utterances: 4, speechS: 7.2, meanDelayMs: 1100, lost: 0 },
      { utterances: 3, speechS: 5.4, meanDelayMs: 300, lost: 1 },
      { utterances: 2, speechS: 2.4, meanDelayMs: 1325, lost: 0 },
      { utterances: 3, speechS: 4.8, meanDelayMs: 600, lost: 0 },
    ]);
  });
});
