import { describe, expect, it } from "vitest";

describe("Challenge 1: read a log that was cut off mid write", () => {
  const good = '{"type":"asked","text":"hi"}\n{"type":"started","call":1}\n';

  it("drops a torn last line and refuses damage anywhere else", async () => {
    // @ts-expect-error challenge
    const { parseLog } = await import("./durable-agent-runs.js");
    expect(parseLog(good)).toHaveLength(2);
    expect(parseLog(`${good}{"type":"finis`)).toHaveLength(2);
    expect(parseLog("")).toEqual([]);
    expect(() => parseLog(`{"type":"ask\n${good}`)).toThrow();
    expect(() => parseLog(`${good}{"type":"finis\n`)).toThrow();
  });
});

describe("Challenge 2: notice a model going in circles", () => {
  const call = (tool: string, order: string) => ({ type: "model" as const, reply: { tool, args: { order } } });

  it("is true only when the last calls are all the same", async () => {
    // @ts-expect-error challenge
    const { isLooping } = await import("./durable-agent-runs.js");
    const round = [call("find", "A"), { type: "started" as const, call: 1 }, { type: "finished" as const, call: 1, output: "none" }];
    const same = [...round, ...round, ...round];
    expect(isLooping(same, 3)).toBe(true);
    expect(isLooping(same.slice(round.length), 3)).toBe(false);
    expect(isLooping([...same, call("find", "B")], 3)).toBe(false);
    expect(isLooping([call("find", "B"), ...same], 3)).toBe(true);
    expect(isLooping([...same, { type: "model", reply: { text: "done" } }], 3)).toBe(false);
  });
});
