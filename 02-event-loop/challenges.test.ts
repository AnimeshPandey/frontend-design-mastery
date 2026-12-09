/**
 * Challenges for chapter 02. Run with:
 *   npx vitest run --config vitest.challenges.config.ts 02-event-loop
 *
 * These fail until you extend event-loop.ts.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — queueMicrotask vs Promise.then ordering", () => {
  it("records both when scheduled in the same turn", async () => {
    // @ts-expect-error challenge export
    const { compareMicrotaskApis } = await import("./event-loop.js");
    const order = compareMicrotaskApis();
    expect(order).toContain("queueMicrotask");
    expect(order).toContain("promise-then");
    expect(order.indexOf("queueMicrotask")).toBeLessThan(order.indexOf("promise-then"));
  });
});

describe("Challenge 2 — microtask starvation guard", () => {
  it("warns when microtasks schedule microtasks beyond N", async () => {
    // @ts-expect-error challenge export
    const { runWithStarvationGuard } = await import("./event-loop.js");
    const r = runWithStarvationGuard({ maxMicrotasks: 5 });
    expect(r.starved).toBe(true);
    expect(r.processed).toBe(5);
  });
});
