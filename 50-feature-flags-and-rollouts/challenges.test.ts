import { describe, expect, it } from "vitest";

describe("Challenge 1 — prerequisite flags", () => {
  it("a flag is on only if its prerequisites are on, and cycles are reported and off", async () => {
    // @ts-expect-error challenge
    const { resolveFlags } = await import("./feature-flags-and-rollouts.js");
    const result = resolveFlags({
      a: { on: true, requires: ["b"] },
      b: { on: true },
      c: { on: true, requires: ["d"] },
      d: { on: false },
      e: { on: true, requires: ["a", "c"] },
      x: { on: true, requires: ["y"] },
      y: { on: true, requires: ["x"] },
    });
    expect(result.values).toEqual({ a: true, b: true, c: false, d: false, e: false, x: false, y: false });
    expect(result.cycles).toEqual([["x", "y"]]);
  });
});

describe("Challenge 2 — exposure logging dedupe", () => {
  it("logs each user, flag and variant once per session and batches on flush", async () => {
    // @ts-expect-error challenge
    const { createExposureLogger } = await import("./feature-flags-and-rollouts.js");
    const batches: unknown[][] = [];
    const log = createExposureLogger((events: unknown[]) => batches.push(events));
    for (let i = 0; i < 5; i++) log.expose("u1", "checkout", "A");
    log.expose("u1", "checkout", "B");
    log.expose("u2", "checkout", "A");
    log.flush();
    log.expose("u1", "checkout", "A");
    log.flush();
    expect(batches).toEqual([
      [
        { user: "u1", flag: "checkout", variant: "A" },
        { user: "u1", flag: "checkout", variant: "B" },
        { user: "u2", flag: "checkout", variant: "A" },
      ],
    ]);
  });
});
