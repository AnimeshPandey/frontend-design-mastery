import { describe, expect, it } from "vitest";

describe("Challenge 1: one bad message must not stop the rest", () => {
  it("tries each job up to the limit, then sets it aside", async () => {
    // @ts-expect-error challenge
    const { drain } = await import("./webhooks-that-arrive-twice.js");
    const tries = new Map<string, number>();
    const handle = (job: string) => {
      tries.set(job, (tries.get(job) ?? 0) + 1);
      if (job === "broken") throw new Error("cannot parse");
      if (job === "slow" && tries.get(job) === 1) throw new Error("timeout");
    };
    expect(drain(["a", "broken", "slow", "b"], handle, 3)).toEqual({ done: ["a", "slow", "b"], dead: ["broken"] });
    expect(tries.get("broken")).toBe(3);
    expect(tries.get("a")).toBe(1);
  });
});

describe("Challenge 2: apply changes in order", () => {
  it("holds a change until the ones before it have arrived, and drops repeats", async () => {
    // @ts-expect-error challenge
    const { createSequencer } = await import("./webhooks-that-arrive-twice.js");
    const push = createSequencer();
    expect(push({ seq: 2, add: 5 })).toEqual([]);
    expect(push({ seq: 1, add: 10 })).toEqual([{ seq: 1, add: 10 }, { seq: 2, add: 5 }]);
    expect(push({ seq: 2, add: 5 })).toEqual([]);
    expect(push({ seq: 4, add: 1 })).toEqual([]);
    expect(push({ seq: 4, add: 1 })).toEqual([]);
    expect(push({ seq: 3, add: 2 })).toEqual([{ seq: 3, add: 2 }, { seq: 4, add: 1 }]);
  });
});
