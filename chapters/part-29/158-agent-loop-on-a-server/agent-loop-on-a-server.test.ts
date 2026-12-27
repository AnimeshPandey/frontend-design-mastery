import { describe, expect, it } from "vitest";
import { LOOPS, runLoop, summarise, traffic } from "./agent-loop-on-a-server.js";

const [bare, capped, guarded] = LOOPS.map((l) => l.limits);

describe("one run", () => {
  it("answers after the tool calls it needs", () => {
    expect(runLoop({ kind: "normal", needed: 2 }, bare!)).toMatchObject({ outcome: "answered", steps: 3, inputTokens: 11_400 });
  });

  it("never stops by itself when the model repeats a call", () => {
    expect(runLoop({ kind: "loops", needed: 1 }, bare!).outcome).toBe("runaway");
    expect(runLoop({ kind: "loops", needed: 1 }, capped!)).toMatchObject({ outcome: "stopped", reason: "step limit", steps: 12 });
    expect(runLoop({ kind: "loops", needed: 1 }, guarded!)).toMatchObject({ outcome: "stopped", reason: "same call repeated", steps: 4 });
  });

  it("recovers from a failed tool only when the model is told", () => {
    expect(runLoop({ kind: "flaky tool", needed: 2 }, bare!).outcome).toBe("failed");
    expect(runLoop({ kind: "flaky tool", needed: 2 }, capped!).outcome).toBe("answered");
  });

  it("is held by a hanging tool without a timeout", () => {
    expect(runLoop({ kind: "slow tool", needed: 2 }, capped!).ms).toBeGreaterThan(600_000);
    expect(runLoop({ kind: "slow tool", needed: 2 }, guarded!).ms).toBeLessThan(20_000);
  });

  it("stops at the token budget when history grows past it", () => {
    expect(runLoop({ kind: "loops", needed: 1 }, { maxInputTokens: 10_000 })).toMatchObject({ outcome: "stopped", reason: "token budget", steps: 2, inputTokens: 6_800 });
  });

  it("keeps spending after the user has gone unless it is cancelled", () => {
    const run = { kind: "user leaves" as const, needed: 6, leavesAt: 4_000 };
    expect(runLoop(run, capped!).tokensAfterLeaving).toBeGreaterThan(0);
    expect(runLoop(run, guarded!)).toMatchObject({ outcome: "cancelled", tokensAfterLeaving: 0 });
  });
});

describe("a thousand runs", () => {
  const runs = traffic(158, 1_000);

  it("is the same every time", () => {
    expect(traffic(158, 1_000)).toEqual(runs);
  });

  it("property: for any seed, more guards never answer fewer people or spend more tokens", () => {
    for (const seed of [1, 7, 42, 99, 2026]) {
      const [x, y, z] = LOOPS.map((l) => summarise(traffic(seed, 300), l.limits));
      expect(y!.answered).toBeGreaterThanOrEqual(x!.answered);
      expect(z!.answered).toBe(y!.answered);
      expect(z!.inputTokens).toBeLessThanOrEqual(y!.inputTokens);
      expect(z!.afterLeaving).toBe(0);
    }
  });

  it("answers more people for fewer tokens with every guard", () => {
    const [a, b, c] = LOOPS.map((l) => summarise(runs, l.limits));
    expect(b!.answered).toBeGreaterThan(a!.answered);
    expect(c!.answered).toBe(b!.answered);
    expect(c!.inputTokens).toBeLessThan(b!.inputTokens);
    expect(b!.inputTokens).toBeLessThan(a!.inputTokens);
    expect(c!.runaway).toBe(0);
  });
});
