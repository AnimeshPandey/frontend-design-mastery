import { describe, expect, it } from "vitest";

describe("Challenge 1: spot a model that is going round in circles", () => {
  const call = (name: string, args: Record<string, unknown>) => ({ name, args });

  it("is true when the last calls are the same tool with the same arguments, in any key order", async () => {
    // @ts-expect-error challenge
    const { isRepeating } = await import("./agent-loop-on-a-server.js");
    const calls = [call("find", { q: "a" }), call("find", { q: "b", n: 1 }), call("find", { n: 1, q: "b" }), call("find", { q: "b", n: 1 })];
    expect(isRepeating(calls, 3)).toBe(true);
    expect(isRepeating(calls, 4)).toBe(false);
  });

  it("is false for different arguments, a different tool or too few calls", async () => {
    // @ts-expect-error challenge
    const { isRepeating } = await import("./agent-loop-on-a-server.js");
    expect(isRepeating([call("find", { page: 1 }), call("find", { page: 2 })], 2)).toBe(false);
    expect(isRepeating([call("find", {}), call("read", {})], 2)).toBe(false);
    expect(isRepeating([call("find", {})], 2)).toBe(false);
  });
});

describe("Challenge 2: make the history fit", () => {
  const history = [
    { id: "task", kind: "user", tokens: 100 },
    { id: "r1", kind: "tool_result", tokens: 900 },
    { id: "a1", kind: "assistant", tokens: 100 },
    { id: "r2", kind: "tool_result", tokens: 800 },
    { id: "r3", kind: "tool_result", tokens: 700 },
  ];

  it("empties the oldest tool results first and keeps every message in place", async () => {
    // @ts-expect-error challenge
    const { fitHistory } = await import("./agent-loop-on-a-server.js");
    const out = fitHistory(history, 1_800);
    expect(out.map((m: { id: string; tokens: number }) => [m.id, m.tokens])).toEqual([["task", 100], ["r1", 10], ["a1", 100], ["r2", 800], ["r3", 700]]);
    expect(history[1]!.tokens).toBe(900);
  });

  it("never empties the newest tool result, and says when it cannot fit", async () => {
    // @ts-expect-error challenge
    const { fitHistory } = await import("./agent-loop-on-a-server.js");
    expect(fitHistory(history, 1_000).map((m: { tokens: number }) => m.tokens)).toEqual([100, 10, 100, 10, 700]);
    expect(() => fitHistory(history, 500)).toThrow(/cannot fit/);
  });
});
