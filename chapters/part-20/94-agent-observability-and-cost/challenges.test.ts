import { describe, expect, it } from "vitest";

const node = (kind: string, id: string, start: number, end: number, status: string, children: unknown[] = [], name?: string) => ({ kind, id, ...(name ? { name } : {}), start, end, status, children });

describe("Challenge 1 — build a span tree from an AG-UI event log", () => {
  it("nests steps, subagents, messages and tool calls, and closes everything on RUN_ERROR", async () => {
    // @ts-expect-error challenge
    const { traceTree } = await import("./agent-observability-and-cost.js");
    const events = [
      { type: "RUN_STARTED", timestamp: 0, threadId: "t", runId: "r1" },
      { type: "STEP_STARTED", timestamp: 5, stepName: "plan" },
      { type: "TEXT_MESSAGE_START", timestamp: 10, messageId: "m1", role: "assistant" },
      { type: "TEXT_MESSAGE_END", timestamp: 400, messageId: "m1" },
      { type: "STEP_FINISHED", timestamp: 410, stepName: "plan" },
      { type: "STEP_STARTED", timestamp: 420, stepName: "research" },
      { type: "SUBAGENT_STARTED", timestamp: 430, subagentRunId: "s1", name: "orders" },
      { type: "SUBAGENT_STARTED", timestamp: 440, subagentRunId: "s2", name: "policy" },
      { type: "TOOL_CALL_START", timestamp: 450, toolCallId: "c1", toolCallName: "searchOrders", subagentRunId: "s1" },
      { type: "TEXT_MESSAGE_START", timestamp: 460, messageId: "m2", role: "assistant", subagentRunId: "s2" },
      { type: "TOOL_CALL_END", timestamp: 470, toolCallId: "c1", subagentRunId: "s1" },
      { type: "TEXT_MESSAGE_END", timestamp: 900, messageId: "m2", subagentRunId: "s2" },
      { type: "SUBAGENT_FINISHED", timestamp: 910, subagentRunId: "s2" },
      { type: "TOOL_CALL_RESULT", timestamp: 1500, messageId: "t1", toolCallId: "c1", content: "[]" },
      { type: "SUBAGENT_ERROR", timestamp: 1510, subagentRunId: "s1", message: "no orders" },
      { type: "STEP_FINISHED", timestamp: 1520, stepName: "research" },
      { type: "STEP_STARTED", timestamp: 1530, stepName: "answer" },
      { type: "TEXT_MESSAGE_START", timestamp: 1540, messageId: "m3", role: "assistant" },
      { type: "TOOL_CALL_START", timestamp: 1600, toolCallId: "c2", toolCallName: "refundQuote" },
      { type: "RUN_ERROR", timestamp: 2000, message: "upstream timeout" },
    ];
    expect(traceTree(events)).toEqual(
      node("run", "r1", 0, 2000, "error", [
        node("step", "plan", 5, 410, "ok", [node("message", "m1", 10, 400, "ok")]),
        node("step", "research", 420, 1520, "ok", [
          node("subagent", "s1", 430, 1510, "error", [node("tool", "c1", 450, 1500, "ok", [], "searchOrders")], "orders"),
          node("subagent", "s2", 440, 910, "ok", [node("message", "m2", 460, 900, "ok")], "policy"),
        ]),
        node("step", "answer", 1530, 2000, "error", [node("message", "m3", 1540, 2000, "error"), node("tool", "c2", 1600, 2000, "error", [], "refundQuote")]),
      ]),
    );
  });

  it("infers unannounced subagents and leaves a cut-off log open", async () => {
    // @ts-expect-error challenge
    const { traceTree } = await import("./agent-observability-and-cost.js");
    const events = [
      { type: "RUN_STARTED", timestamp: 0, threadId: "t", runId: "r2" },
      { type: "STEP_STARTED", timestamp: 10, stepName: "work" },
      { type: "TEXT_MESSAGE_START", timestamp: 20, messageId: "m1", role: "assistant", subagentRunId: "s9" },
      { type: "TEXT_MESSAGE_END", timestamp: 300, messageId: "m1", subagentRunId: "s9" },
      { type: "STEP_STARTED", timestamp: 310, stepName: "check", subagentRunId: "s9" },
      { type: "TOOL_CALL_START", timestamp: 320, toolCallId: "c1", toolCallName: "lookup", subagentRunId: "s9" },
      { type: "TEXT_MESSAGE_START", timestamp: 700, messageId: "m2", role: "assistant" },
    ];
    expect(traceTree(events)).toEqual(
      node("run", "r2", 0, 700, "open", [
        node("step", "work", 10, 700, "open", [
          node("subagent", "s9", 20, 700, "inferred", [node("message", "m1", 20, 300, "ok"), node("step", "check", 310, 700, "open", [node("tool", "c1", 320, 700, "open", [], "lookup")])]),
          node("message", "m2", 700, 700, "open"),
        ]),
      ]),
    );
  });
});

const prices = {
  "m-large": { input: 3, cachedInput: 0.3, cacheWrite: 3.75, output: 15 },
  "m-small": { input: 0.25, cachedInput: 0.025, cacheWrite: 0.3, output: 1.25 },
};

describe("Challenge 2 — price a thread from its runs' usage", () => {
  it("counts each run once, prices each part, and marks failed runs", async () => {
    // @ts-expect-error challenge
    const { threadCost } = await import("./agent-observability-and-cost.js");
    const events = [
      { type: "RUN_STARTED", threadId: "t", runId: "r1" },
      { type: "TEXT_MESSAGE_CONTENT", messageId: "m", delta: "hi" },
      { type: "RUN_FINISHED", threadId: "t", runId: "r1", usage: [
        { provider: "p", model: "m-large", inputTokens: 10_000, outputTokens: 2_000, totalTokens: 12_000, cachedInputTokens: 6_000, cacheWriteInputTokens: 1_000, reasoningTokens: 800 },
        { provider: "p", model: "m-small", inputTokens: 4_000, outputTokens: 500 },
      ] },
      { type: "RUN_STARTED", threadId: "t", runId: "r2", parentRunId: "r1" },
      { type: "RUN_FINISHED", threadId: "t", runId: "r2", usage: [{ model: "m-small", inputTokens: 2_000, outputTokens: 100 }] },
      { type: "RUN_ERROR", message: "flush failed" },
      { type: "RUN_STARTED", threadId: "t", runId: "r3" },
      { type: "RUN_ERROR", message: "model overloaded", usage: [{ model: "m-large", inputTokens: 1_000, outputTokens: 50 }] },
    ];
    const r = threadCost(events, prices);
    expect(r.cost).toBeCloseTo(0.05055, 9);
    expect(r).toMatchObject({ totalTokens: 19_650, failedRuns: ["r2", "r3"], problems: [] });
  });

  it("leaves out entries that break the accounting, and says why", async () => {
    // @ts-expect-error challenge
    const { threadCost } = await import("./agent-observability-and-cost.js");
    const events = [
      { type: "RUN_STARTED", threadId: "t", runId: "a" },
      { type: "RUN_FINISHED", threadId: "t", runId: "a", usage: [
        { model: "m-large", inputTokens: 1_000, outputTokens: 100, totalTokens: 1_200 },
        { model: "m-large", inputTokens: 1_000, outputTokens: 100, cachedInputTokens: 800, cacheWriteInputTokens: 300 },
        { model: "m-large", inputTokens: 1_000, reasoningTokens: 10 },
        { model: "m-x", inputTokens: 10, outputTokens: 10 },
        { model: "m-small", outputTokens: 10, reasoningTokens: 20 },
        { model: "m-small", inputTokens: 1_000, outputTokens: 0 },
      ] },
    ];
    expect(threadCost(events, prices)).toEqual({
      cost: 0.00025,
      totalTokens: 1_000,
      failedRuns: [],
      problems: [
        "a m-large: totalTokens is not inputTokens plus outputTokens",
        "a m-large: cache counts exceed inputTokens",
        "a m-large: outputTokens not reported",
        "a m-x: no price",
        "a m-small: inputTokens not reported",
        "a m-small: reasoningTokens exceed outputTokens",
      ],
    });
  });
});
