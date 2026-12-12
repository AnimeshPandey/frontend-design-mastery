import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CONSUMERS, GUARDS, METHODS, attribute, call, cost, counted, day, raw, spans, spend, toUsage, trace, trueCost, trueTokens } from "./agent-observability-and-cost.js";

describe("agent observability and cost", () => {
  it("translates a provider that reports cache tokens beside a smaller input count", () => {
    const c = { provider: "beta" as const, fresh: 1_000, read: 6_000, write: 3_000, text: 400, reasoning: 100 };
    const u = toUsage(raw(c), "beta");
    expect(u).toMatchObject({ inputTokens: 10_000, outputTokens: 500, totalTokens: 10_500, cachedInputTokens: 6_000, cacheWriteInputTokens: 3_000 });
    expect(u.reasoningTokens).toBeUndefined();
    expect(cost(u)).toBeCloseTo((1_000 * 3 + 6_000 * 0.3 + 3_000 * 3.75 + 500 * 15) / 1e6, 12);
    expect(counted(raw(c), "beta", CONSUMERS[0]).tokens).toBe(1_500);
  });

  it("splits overlapping tool calls instead of counting them twice", () => {
    const events = [
      { type: "RUN_STARTED", timestamp: 0 },
      { type: "STEP_STARTED", timestamp: 0, stepName: "s" },
      { type: "TOOL_CALL_START", timestamp: 0, toolCallId: "a", toolCallName: "x" },
      { type: "TOOL_CALL_START", timestamp: 0, toolCallId: "b", toolCallName: "y" },
      { type: "TOOL_CALL_RESULT", timestamp: 100, toolCallId: "a" },
      { type: "TOOL_CALL_RESULT", timestamp: 300, toolCallId: "b" },
      { type: "STEP_FINISHED", timestamp: 400, stepName: "s" },
      { type: "RUN_FINISHED", timestamp: 400 },
    ];
    const ss = spans(events);
    expect(Object.fromEntries(attribute(ss, METHODS[1]))).toEqual({ "run overhead": 0, orchestration: 100, "tool x": 100, "tool y": 300 });
    expect(Object.fromEntries(attribute(ss, METHODS[2]))).toEqual({ "tool x": 50, "tool y": 250, orchestration: 100 });
  });

  it("property: translation is exact, time adds up to the wall clock, and reserving never overspends", () => {
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      for (let i = 0; i < 50; i++) {
        const c = call(rng);
        const got = counted(raw(c), c.provider, CONSUMERS[2]);
        expect(got.tokens).toBe(trueTokens(c));
        expect(got.dollars).toBeCloseTo(trueCost(c), 12);
      }
      const ss = spans(trace(rng));
      const total = [...attribute(ss, METHODS[2]).values()].reduce((a, b) => a + b, 0);
      expect(total).toBeCloseTo(ss[0]!.end - ss[0]!.start, 6);
      for (const runs of day(rng, 20)) for (const g of GUARDS.slice(2)) expect(spend(runs, 1, g).spent).toBeLessThanOrEqual(1);
    }
  });
});
