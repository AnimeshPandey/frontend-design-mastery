/**
 * Challenges for chapter 04.
 */
import { describe, expect, it } from "vitest";
import { LayoutModel } from "./layout-thrashing.js";

describe("Challenge 1 — auto-batching scheduler", () => {
  it("coalesces writes before a flush read", async () => {
    // @ts-expect-error challenge export
    const { BatchedLayoutScheduler } = await import("./layout-thrashing.js");
    const model = new LayoutModel();
    const sched = new BatchedLayoutScheduler(model);
    sched.scheduleWrite(() => model.write(1));
    sched.scheduleWrite(() => model.write(1));
    sched.scheduleRead(() => model.read());
    await sched.flush();
    expect(model.stats().layouts).toBe(1);
  });
});

describe("Challenge 2 — thrash pattern detector", () => {
  it("flags interleaved read/write sequences", async () => {
    // @ts-expect-error challenge export
    const { detectThrash } = await import("./layout-thrashing.js");
    const ops = ["write", "read", "write", "read"] as const;
    expect(detectThrash(ops)).toEqual({ thrashing: true, forcedLayouts: 2 });
  });
});
