import { describe, expect, it, vi } from "vitest";
import { createDurableAgentRuns, memoryLog, type Event, type Log, type Reply, type Tool } from "./durable-agent-runs.js";

const script: Reply[] = [{ tool: "refund", args: { amount: 40 } }, { text: "done" }];
const scripted = (replies: Reply[] = script) =>
  vi.fn((history: Event[]) => replies[history.filter((event) => event.type === "model").length]!);

function bank() {
  const paid = new Map<string, number>();
  const run = vi.fn((args: Record<string, unknown>, key: string) => {
    if (!paid.has(key)) paid.set(key, Number(args.amount));
    return `paid ${paid.get(key)}`;
  });
  return { paid, run };
}

const start = (tool: Tool, log = memoryLog(), model = scripted()) => ({
  log,
  model,
  runner: createDurableAgentRuns({ id: "r1", log, model, tools: { refund: tool } }),
});

describe("durable agent runs", () => {
  it("records every step and finishes", () => {
    const { runner, log } = start({ run: bank().run });
    expect(runner.resume()).toEqual({ state: "done", text: "done" });
    expect(log.read().map((event) => event.type)).toEqual(["model", "started", "finished", "model"]);
  });

  it("asks the model nothing on a finished run", () => {
    const { runner, model } = start({ run: bank().run });
    runner.resume();
    runner.resume();
    expect(model).toHaveBeenCalledTimes(2);
  });

  it("waits for a person, survives a restart, and takes one decision for the waiting call only", () => {
    const money = bank();
    const { runner, log, model } = start({ needsApproval: true, run: money.run });
    expect(runner.resume()).toMatchObject({ state: "waiting", call: 1, tool: "refund" });
    expect(start({ needsApproval: true, run: money.run }, log, model).runner.resume()).toMatchObject({ state: "waiting" });
    expect(money.run).not.toHaveBeenCalled();
    expect(runner.decide(2, true)).toBe(false);
    expect(runner.decide(1, true)).toBe(true);
    expect(runner.decide(1, false)).toBe(false);
    expect(runner.resume()).toEqual({ state: "done", text: "done" });
    expect(money.paid.size).toBe(1);
  });

  it("takes no decision for a call that needs none, or that has already started", () => {
    const asked: Event[] = [{ type: "model", reply: script[0]! }];
    expect(start({ run: bank().run }, memoryLog([...asked])).runner.decide(1, false)).toBe(false);
    const started = memoryLog([...asked, { type: "started", call: 1 }]);
    expect(start({ needsApproval: true, run: bank().run }, started).runner.decide(1, false)).toBe(false);
  });

  it("does not run a refused call, and tells the model", () => {
    const money = bank();
    const { runner, log } = start({ needsApproval: true, run: money.run });
    runner.resume();
    runner.decide(1, false);
    expect(runner.resume()).toEqual({ state: "done", text: "done" });
    expect(money.run).not.toHaveBeenCalled();
    expect(log.read()).toContainEqual({ type: "finished", call: 1, output: "a person said no" });
  });

  it("answers a call to a tool that does not exist, including inherited names", () => {
    const { log, runner } = start({ run: bank().run }, memoryLog(), scripted([{ tool: "toString", args: {} }, { text: "ok" }]));
    expect(runner.resume()).toEqual({ state: "done", text: "ok" });
    expect(log.read()).toContainEqual({ type: "finished", call: 1, output: "no tool named toString" });
  });

  it("stops a model that keeps calling tools", () => {
    const model = vi.fn((): Reply => ({ tool: "refund", args: { amount: 1 } }));
    const runner = createDurableAgentRuns({ id: "r1", log: memoryLog(), model, tools: { refund: { run: bank().run } }, maxCalls: 3 });
    expect(runner.resume()).toEqual({ state: "too_long" });
    expect(model).toHaveBeenCalledTimes(3);
  });

  it("steps aside when another worker wrote first", () => {
    const inner = memoryLog();
    const raced: Log = {
      read: inner.read,
      append: (event, seen) => {
        inner.append({ type: "model", reply: { text: "from the other worker" } }, seen);
        return inner.append(event, seen);
      },
    };
    const runner = createDurableAgentRuns({ id: "r1", log: raced, model: scripted(), tools: {} });
    expect(runner.resume()).toEqual({ state: "overtaken" });
    expect(inner.read()).toHaveLength(1);
  });

  it("property: wherever the process dies, the finished run pays once and asks each question once", () => {
    for (let dieAt = 0; dieAt < 8; dieAt++) {
      const money = bank();
      const inner = memoryLog();
      let step = 0;
      const tick = () => {
        if (step++ === dieAt) throw new Error("killed");
      };
      // Each write and each tool call is a place to die, before the write and after the payment.
      const log: Log = { read: inner.read, append: (event, seen) => (tick(), inner.append(event, seen)) };
      const model = scripted();
      const tool: Tool = { run: (args, key) => (money.run(args, key), tick(), "paid") };
      const runner = () => createDurableAgentRuns({ id: "r1", log, model, tools: { refund: tool } });
      let status;
      for (let attempt = 0; attempt < 3 && !status; attempt++) {
        try {
          status = runner().resume();
        } catch {
          // the next worker picks it up
        }
      }
      expect(status).toEqual({ state: "done", text: "done" });
      expect([...money.paid.values()]).toEqual([40]);
      expect(inner.read().filter((event) => event.type === "model")).toHaveLength(2);
    }
  });
});
