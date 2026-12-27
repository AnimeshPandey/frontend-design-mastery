import { describe, expect, it } from "vitest";
import { RunLog, frame, problems, readFrames, record, run, type AgentEvent, type Entry, type Step } from "./the-agent-stream-from-the-server.js";

const ids = { threadId: "t", runId: "r" };
const all = async <T>(source: AsyncIterable<T>): Promise<T[]> => {
  const got: T[] = [];
  for await (const item of source) got.push(item);
  return got;
};
const types = (events: AgentEvent[]): string[] => events.map((e) => e.type);
const tool = (id: string, call: () => Promise<string>, args: unknown = {}): Step => ({ kind: "tool", id, name: "look", args, call });

describe("the-agent-stream-from-the-server", () => {
  it("joins text into one message and closes it before a tool call", async () => {
    const events = await all(run(ids, [{ kind: "text", text: "a" }, { kind: "text", text: "" }, { kind: "text", text: "b" }, tool("c", async () => "ok")]));
    expect(types(events)).toEqual(["RUN_STARTED", "TEXT_MESSAGE_START", "TEXT_MESSAGE_CONTENT", "TEXT_MESSAGE_CONTENT", "TEXT_MESSAGE_END", "TOOL_CALL_START", "TOOL_CALL_ARGS", "TOOL_CALL_END", "TOOL_CALL_RESULT", "RUN_FINISHED"]);
    expect(problems(events)).toEqual([]);
  });

  it("closes what is open and keeps the reason on the server when something throws", async () => {
    const events = await all(run(ids, [{ kind: "text", text: "a" }, tool("c", async () => Promise.reject(new Error("secret")))]));
    expect(events.at(-1)).toEqual({ type: "RUN_ERROR", message: "The run failed.", code: "failed" });
    expect(JSON.stringify(events)).not.toContain("secret");
    expect(problems(events)).toEqual([]);
  });

  it("does not open a tool call whose arguments cannot be written", async () => {
    const circle: Record<string, unknown> = {};
    circle["self"] = circle;
    const events = await all(run(ids, [tool("c", async () => "ok", circle)]));
    expect(types(events)).toEqual(["RUN_STARTED", "RUN_ERROR"]);
  });

  it("does not run a step after a stop, also when the stop comes during the last tool", async () => {
    const stop = new AbortController();
    let ran = 0;
    const events = await all(run(ids, [tool("a", async () => (stop.abort(), "x")), tool("b", async () => (ran++, "y"))], stop.signal));
    expect(ran).toBe(0);
    expect(events.at(-1)).toMatchObject({ type: "RUN_ERROR", code: "cancelled" });
    const late = new AbortController();
    const last = await all(run(ids, [tool("a", async () => (late.abort(), "x"))], late.signal));
    expect(last.at(-1)).toMatchObject({ code: "cancelled" });
  });

  it("ends a run that needs a person, without running what follows", async () => {
    let ran = 0;
    const events = await all(run(ids, [{ kind: "ask", interrupt: { id: "i", reason: "confirmation" } }, tool("b", async () => (ran++, "y"))]));
    expect(events.at(-1)).toMatchObject({ outcome: { type: "interrupt", interrupts: [{ id: "i" }] } });
    expect(ran).toBe(0);
  });

  it("gives a late reader the whole run and a waiting reader each new event", async () => {
    const log = new RunLog();
    const waiting = all(log.after(0));
    await record(run(ids, [{ kind: "text", text: "a" }]), log);
    expect(await waiting).toEqual(await all(log.after(0)));
    expect((await waiting).map((e) => e.id)).toEqual([1, 2, 3, 4, 5]);
    expect(() => log.add({ type: "RUN_STARTED", ...ids })).toThrow(/ended/);
    await expect(all(log.after(-1))).rejects.toThrow(/whole number/);
    await expect(all(log.after(1.5))).rejects.toThrow(/whole number/);
  });

  it("keeps an unfinished frame for the next chunk", () => {
    const text = frame({ id: 1, event: { type: "RUN_STARTED", ...ids } }) + frame({ id: 2, event: { type: "TEXT_MESSAGE_END", messageId: "m\n\nx" } });
    for (let cut = 0; cut <= text.length; cut++) {
      const first = readFrames(text.slice(0, cut));
      const second = readFrames(first.rest + text.slice(cut));
      expect([...first.entries, ...second.entries].map((e) => e.id), `cut at ${cut}`).toEqual([1, 2]);
      expect(second.rest).toBe("");
    }
  });

  it("reports broken orders", () => {
    expect(problems([{ type: "TEXT_MESSAGE_END", messageId: "m" }])).toEqual(["TEXT_MESSAGE_END before the run started", "end of m, which is not open"]);
    expect(problems([{ type: "RUN_STARTED", ...ids }])).toEqual(["the run never ended"]);
    expect(problems([{ type: "RUN_STARTED", ...ids }, { type: "TOOL_CALL_START", toolCallId: "c", toolCallName: "x" }, { type: "RUN_FINISHED", ...ids, outcome: { type: "success" } }])).toEqual(["c was left open"]);
  });

  it("property: any steps give a sound order and any last id gives exactly what followed", async () => {
    for (let seed = 1; seed <= 60; seed++) {
      let state = seed;
      const pick = (n: number): number => (state = (state * 48271) % 2147483647) % n;
      const steps: Step[] = Array.from({ length: pick(6) }, (_, i): Step => {
        const kind = pick(4);
        if (kind === 0) return { kind: "text", text: pick(3) === 0 ? "" : "word " };
        if (kind === 1) return tool(`c${i}`, async () => "ok");
        if (kind === 2) return tool(`c${i}`, async () => Promise.reject(new Error("no")));
        return { kind: "ask", interrupt: { id: `i${i}`, reason: "confirmation" } };
      });
      const log = new RunLog();
      await record(run(ids, steps), log);
      const entries: Entry[] = await all(log.after(0));
      expect(problems(entries.map((e) => e.event)), `seed ${seed}`).toEqual([]);
      const last = pick(entries.length + 1);
      expect(await all(log.after(last))).toEqual(entries.slice(last));
    }
  });
});
