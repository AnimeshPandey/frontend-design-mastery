import { describe, expect, it } from "vitest";
import { problems, run, type AgentEvent, type Step } from "./the-agent-stream-from-the-server.js";

const ids = { threadId: "t", runId: "r" };
const events = async (steps: Step[]): Promise<AgentEvent[]> => {
  const got: AgentEvent[] = [];
  for await (const event of run(ids, steps)) got.push(event);
  return got;
};
const tool: Step = { kind: "tool", id: "c", name: "look", args: { q: 1 }, call: async () => "found" };
const text = (value: string): Step => ({ kind: "text", text: value });

describe("Challenge 1: fewer events, same words", () => {
  it("joins neighbouring text of one message and leaves everything else in place", async () => {
    // @ts-expect-error challenge
    const { coalesce } = await import("./the-agent-stream-from-the-server.js");
    const source = await events([text("a"), text("b"), text("c"), tool, text("d"), text("e")]);
    const before = JSON.stringify(source);
    const small: AgentEvent[] = coalesce(source);
    expect(small.filter((e) => e.type === "TEXT_MESSAGE_CONTENT").map((e) => (e as { delta: string }).delta)).toEqual(["abc", "de"]);
    expect(small.filter((e) => e.type !== "TEXT_MESSAGE_CONTENT")).toEqual(source.filter((e) => e.type !== "TEXT_MESSAGE_CONTENT"));
    expect(problems(small)).toEqual([]);
    expect(JSON.stringify(source)).toBe(before); // the input is left alone
  });
});

describe("Challenge 2: a snapshot for a screen that joins late", () => {
  it("gives the messages, the tool calls and how the run stands", async () => {
    // @ts-expect-error challenge
    const { snapshot } = await import("./the-agent-stream-from-the-server.js");
    const source = await events([text("Hi "), text("there"), tool]);
    expect(snapshot(source)).toEqual({
      messages: [{ id: "r-m1", text: "Hi there" }],
      toolCalls: [{ id: "c", name: "look", args: '{"q":1}', result: "found" }],
      status: "done",
    });
    expect(snapshot(source.slice(0, 3))).toEqual({ messages: [{ id: "r-m1", text: "Hi " }], toolCalls: [], status: "running" });
    expect(snapshot(await events([{ kind: "ask", interrupt: { id: "i", reason: "confirmation" } }])).status).toBe("waiting");
    const failing: Step = { kind: "tool", id: "x", name: "look", args: {}, call: async () => Promise.reject(new Error("no")) };
    expect(snapshot(await events([failing]))).toEqual({ messages: [], toolCalls: [{ id: "x", name: "look", args: "{}" }], status: "failed" });
  });
});
