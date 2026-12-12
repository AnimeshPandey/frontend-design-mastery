import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";
import { FILTER_UPDATES, createScheduler, createSuspense, typingRun } from "./react-concurrent-model.js";
import { mulberry32 } from "../../../lib/rng.js";
import type { Update } from "./react-concurrent-model.js";

describe("concurrent model", () => {
  it("urgent commits before transition", () => {
    const clock = fakeClock(0);
    const s = createScheduler(clock);
    s.schedule({ id: "t", kind: "transition", workMs: 10 });
    s.schedule({ id: "u", kind: "urgent", workMs: 1 });
    expect(s.flush()).toEqual(["u", "t"]);
  });

  it("Suspense tracks fallback timing", () => {
    const clock = fakeClock(0);
    const sus = createSuspense(clock);
    expect(sus.read("x", 100)).toBe("pending");
    expect(sus.showingFallback()).toBe(true);
    clock.advance(100);
    expect(sus.read("x", 100)).toBe("ready");
    expect(sus.fallbackVisibleMs()).toBe(100);
  });
});

describe("property: urgent work goes first", () => {
  it("commits every urgent update before any transition, in arrival order within each kind, and takes the summed work", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const clock = fakeClock();
      const s = createScheduler(clock);
      const updates: Update[] = Array.from({ length: rng.int(1, 15) }, (_, i) => ({ id: `u${i}`, kind: rng.next() < 0.5 ? "urgent" : "transition", workMs: rng.int(1, 50) }));
      for (const u of updates) s.schedule(u);
      const order = s.flush();
      const ids = (k: Update["kind"]) => updates.filter((u) => u.kind === k).map((u) => u.id);
      expect(order).toEqual([...ids("urgent"), ...ids("transition")]);
      expect(clock.now()).toBe(updates.reduce((a, u) => a + u.workMs, 0));
      expect(s.pending()).toBe(0);
    }
  });
});

describe("typingRun", () => {
  it("trades input delay, result latency and thrown-away render work", () => {
    const word = [[0, 100, 500]];
    expect(FILTER_UPDATES.map((u) => typingRun(word, u))).toEqual([
      { inputP75: 140, resultsMs: 120, wastedS: 0.2 },
      { inputP75: 22, resultsMs: 420, wastedS: 0.1 },
      { inputP75: 4, resultsMs: 122, wastedS: 0.2 },
      { inputP75: 2, resultsMs: 32, wastedS: 0.1 },
    ]);
  });
});
