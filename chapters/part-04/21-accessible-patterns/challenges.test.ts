/**
 * Challenges for chapter 21.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — nested traps", () => {
  it("inner trap receives tab until closed, then outer resumes", async () => {
    // @ts-expect-error challenge export
    const { createNestedFocusTrap } = await import("./accessible-patterns.js");
    const root = createNestedFocusTrap();
    root.open(["outer-a", "outer-b"], "page-btn");
    root.openNested(["inner-ok"], "outer-a");
    root.tab();
    expect(root.focusId).toBe("inner-ok");
    root.closeNested();
    expect(root.focusId).toBe("outer-a");
  });
});

describe("Challenge 2 — assertive vs polite queueing", () => {
  it("assertive clears pending polite messages", async () => {
    // @ts-expect-error challenge export
    const { createQueuedLiveRegion } = await import("./accessible-patterns.js");
    const live = createQueuedLiveRegion();
    live.announce("polite hello", "polite");
    live.announce("ALERT", "assertive");
    expect(live.visible).toEqual(["ALERT"]);
  });
});
