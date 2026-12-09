import { describe, expect, it } from "vitest";
import { fakeClock } from "../lib/clock.js";
import { createScheduler, createSuspense } from "./react-concurrent-model.js";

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
