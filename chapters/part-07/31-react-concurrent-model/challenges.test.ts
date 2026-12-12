import { describe, expect, it } from "vitest";

describe("Challenge 1 — tearing detection", () => {
  it("flags torn reads across lanes", async () => {
    // @ts-expect-error challenge
    const { createTearingProbe } = await import("./react-concurrent-model.js");
    const p = createTearingProbe();
    p.write("count", 1, "transition");
    p.write("count", 2, "urgent");
    expect(p.torn("count")).toBe(true);
  });
});

describe("Challenge 2 — Suspense waterfall vs parallel", () => {
  it("parallel suspense resolves faster than sequential", async () => {
    // @ts-expect-error challenge
    const { measureSuspenseGraph } = await import("./react-concurrent-model.js");
    const { fakeClock } = await import("../../../lib/clock.js");
    const clock = fakeClock(0);
    const seq = measureSuspenseGraph(clock, "sequential", [50, 50]);
    const par = measureSuspenseGraph(clock, "parallel", [50, 50]);
    expect(par).toBeLessThan(seq);
  });
});
