import { describe, expect, it } from "vitest";
import { createFocusTrap, createLiveRegion } from "./accessible-patterns.js";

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
