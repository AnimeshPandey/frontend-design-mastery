import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { EVENT_TYPES, type Ev, agentRun, apply, applyPatchLite, bespoke, run, snapshotHistory } from "./ag-ui-event-protocol.js";

const R = { type: "RUN_STARTED", threadId: "t", runId: "r" };
const F = { type: "RUN_FINISHED", threadId: "t", runId: "r" };

describe("the AG-UI reducer", () => {
  it("knows the 31 event types of AG-UI 1.0 and enforces the run lifecycle", () => {
    expect(EVENT_TYPES.size).toBe(31);
    expect(run([{ type: "TEXT_MESSAGE_START", messageId: "m" }]).violation).toMatch(/outside an active run/);
    expect(run([R, R]).violation).toMatch(/while a run is active/);
    expect(run([R, { type: "TEXT_MESSAGE_START", messageId: "m" }, F]).violation).toMatch(/still open/);
    expect(run([R, F, { type: "TEXT_MESSAGE_START", messageId: "m" }]).status).toBe("rejected");
    expect(run([R, F, { type: "RUN_ERROR", message: "flush failed" }]).status).toBe("failed");
    expect(run([R, { ...F, outcome: { type: "interrupt", interrupts: [{ id: "i", reason: "approval" }] } }]).status).toBe("interrupted");
    expect(run([R, { ...F, outcome: { type: "cancelled" } }]).status).toBe("cancelled");
    expect(run([R, { type: "TEXT_MESSAGE_CHUNK", messageId: "m", delta: "x" }]).violation).toMatch(/expanded/);
    expect(run([R, { type: "STATE_DELTA", delta: [{ op: "replace", path: "/missing", value: 1 }] }, F], { a: 1 })).toMatchObject({ status: "succeeded", state: { a: 1 } });
  });

  it("applies add, replace and remove, and a reopened message appends", () => {
    expect(applyPatchLite({ a: [1, 2], b: { "x/y": 1 } }, [{ op: "add", path: "/a/-", value: 3 }, { op: "remove", path: "/a/0" }, { op: "replace", path: "/b/x~1y", value: 2 }])).toEqual({ a: [2, 3], b: { "x/y": 2 } });
    const m = (delta: string): Ev[] => [{ type: "TEXT_MESSAGE_START", messageId: "m" }, { type: "TEXT_MESSAGE_CONTENT", messageId: "m", delta }, { type: "TEXT_MESSAGE_END", messageId: "m" }];
    expect(run([R, ...m("ab"), ...m("cd"), F]).messages).toEqual([{ id: "m", role: "assistant", content: "abcd" }]);
  });

  it("property: every agent run succeeds, the bespoke reducer misplaces exactly the text streamed during the tool call, and snapshots are idempotent", () => {
    for (let seed = 0; seed < 30; seed++) {
      const events = agentRun(mulberry32(seed));
      const c = run(events);
      expect(c.status).toBe("succeeded");
      expect(c.messages.map((m) => m.role)).toEqual(["assistant", "tool", "assistant"]);
      expect(JSON.parse(c.toolCalls[0]!.args)).toEqual({ query: "streaming markdown parsers", limit: 3 });
      expect(c.state).toEqual({ plan: ["search", "draft", "cite"], done: 3 });
      const i = events.findIndex((e) => e.type === "TOOL_CALL_START");
      const j = events.findIndex((e) => e.type === "TOOL_CALL_END");
      const during = events.slice(i, j).filter((e) => e.type === "TEXT_MESSAGE_CONTENT").reduce((n, e) => n + String(e.delta).length, 0);
      const tool = bespoke(events).bubbles.find((b) => b.kind === "tool search")!;
      expect(tool.text.length - c.toolCalls[0]!.args.length).toBe(during);
      const cut = mulberry32(seed).int(1, events.length - 2);
      expect(["truncated", "rejected"]).toContain(run(events.slice(0, cut)).status);
      const again = snapshotHistory(c, "run-2").reduce(apply, snapshotHistory(c, "run-3").reduce(apply, run(events)));
      expect(again.messages).toEqual(c.messages);
      expect(again.state).toEqual(c.state);
    }
  });
});
