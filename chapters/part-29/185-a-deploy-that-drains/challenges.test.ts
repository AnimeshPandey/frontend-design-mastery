import { describe, expect, it } from "vitest";

describe("Challenge 1: fit the drain into the grace period", () => {
  it("listens for the routing lag, then allows the slowest request", async () => {
    // @ts-expect-error challenge
    const { drainPlan } = await import("./a-deploy-that-drains.js");
    expect(drainPlan({ routingLag: 5_000, slowestRequest: 12_000, grace: 30_000 })).toEqual({ listenFor: 5_000, limit: 17_000 });
    expect(drainPlan({ routingLag: 0, slowestRequest: 1_000, grace: 30_000 })).toEqual({ listenFor: 0, limit: 1_000 });
    expect(drainPlan({ routingLag: 5_000, slowestRequest: 25_000, grace: 30_000 })).toBe(null);
    expect(drainPlan({ routingLag: 40_000, slowestRequest: 1, grace: 30_000 })).toBe(null);
  });
});

describe("Challenge 2: resume a stream without a silent gap", () => {
  it("returns what was missed, or null when some of it is gone", async () => {
    // @ts-expect-error challenge
    const { resumeAfter } = await import("./a-deploy-that-drains.js");
    const buffer = [5, 6, 7].map((id) => ({ id, text: `part ${id}` }));
    const ids = (lastId: number) => resumeAfter(buffer, lastId)?.map((e: { id: number }) => e.id) ?? null;
    expect(ids(6)).toEqual([7]);
    expect(ids(7)).toEqual([]);
    expect(ids(4)).toEqual([5, 6, 7]);
    expect(ids(3)).toBe(null); // event 4 is no longer held
    expect(resumeAfter([], 0)).toEqual([]);
  });
});
