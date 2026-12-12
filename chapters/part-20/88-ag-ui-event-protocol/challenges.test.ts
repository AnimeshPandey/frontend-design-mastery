import { describe, expect, it } from "vitest";
import { run } from "./ag-ui-event-protocol.js";

const R = { type: "RUN_STARTED", threadId: "t", runId: "r" };
const F = { type: "RUN_FINISHED", threadId: "t", runId: "r" };

describe("Challenge 1 — expand chunk events into start, content, end", () => {
  it("synthesises START and END around chunk streams, closing them when anything else arrives", async () => {
    // @ts-expect-error challenge
    const { expandChunks } = await import("./ag-ui-event-protocol.js");
    const events = [
      R,
      { type: "TEXT_MESSAGE_CHUNK", messageId: "m1", delta: "Hel" },
      { type: "TEXT_MESSAGE_CHUNK", delta: "lo" },
      { type: "RAW", event: { vendor: "x" } },
      { type: "TEXT_MESSAGE_CHUNK", delta: "!" },
      { type: "TOOL_CALL_CHUNK", toolCallId: "c1", toolCallName: "search", parentMessageId: "m1", delta: '{"q"' },
      { type: "TOOL_CALL_CHUNK", toolCallName: "search", delta: ":1}" },
      { type: "STATE_DELTA", delta: [] },
      { type: "TEXT_MESSAGE_CHUNK", messageId: "m2", role: "assistant", delta: "a" },
      { type: "TEXT_MESSAGE_CHUNK", messageId: "m3" },
      F,
    ];
    const out = expandChunks(events);
    expect(out).toEqual([
      R,
      { type: "TEXT_MESSAGE_START", messageId: "m1", role: "assistant" },
      { type: "TEXT_MESSAGE_CONTENT", messageId: "m1", delta: "Hel" },
      { type: "TEXT_MESSAGE_CONTENT", messageId: "m1", delta: "lo" },
      { type: "RAW", event: { vendor: "x" } },
      { type: "TEXT_MESSAGE_CONTENT", messageId: "m1", delta: "!" },
      { type: "TEXT_MESSAGE_END", messageId: "m1" },
      { type: "TOOL_CALL_START", toolCallId: "c1", toolCallName: "search", parentMessageId: "m1" },
      { type: "TOOL_CALL_ARGS", toolCallId: "c1", delta: '{"q"' },
      { type: "TOOL_CALL_ARGS", toolCallId: "c1", delta: ":1}" },
      { type: "TOOL_CALL_END", toolCallId: "c1" },
      { type: "STATE_DELTA", delta: [] },
      { type: "TEXT_MESSAGE_START", messageId: "m2", role: "assistant" },
      { type: "TEXT_MESSAGE_CONTENT", messageId: "m2", delta: "a" },
      { type: "TEXT_MESSAGE_END", messageId: "m2" },
      { type: "TEXT_MESSAGE_START", messageId: "m3", role: "assistant" },
      { type: "TEXT_MESSAGE_END", messageId: "m3" },
      F,
    ]);
    expect(run(out).status).toBe("succeeded");
    expect(events[2]).toEqual({ type: "TEXT_MESSAGE_CHUNK", delta: "lo" });
  });

  it("rejects a first chunk missing its identifiers and a continuation that contradicts its opener", async () => {
    // @ts-expect-error challenge
    const { expandChunks } = await import("./ag-ui-event-protocol.js");
    expect(() => expandChunks([R, { type: "TEXT_MESSAGE_CHUNK", delta: "x" }])).toThrow(/messageId/);
    expect(() => expandChunks([R, { type: "TOOL_CALL_CHUNK", toolCallId: "c", delta: "{" }])).toThrow(/toolCallName/);
    expect(() => expandChunks([R, { type: "TEXT_MESSAGE_CHUNK", messageId: "m", delta: "x" }, { type: "TEXT_MESSAGE_CHUNK", role: "user", delta: "y" }])).toThrow(/conflict/);
    expect(() => expandChunks([R, { type: "TOOL_CALL_CHUNK", toolCallId: "c", toolCallName: "a" }, { type: "TOOL_CALL_CHUNK", toolCallName: "b" }])).toThrow(/conflict/);
  });
});

describe("Challenge 2 — RFC 6902 JSON Patch, atomically", () => {
  it("implements add, remove, replace, move, copy and test with JSON Pointer escaping", async () => {
    // @ts-expect-error challenge
    const { applyPatch } = await import("./ag-ui-event-protocol.js");
    expect(applyPatch({ foo: "bar" }, [{ op: "add", path: "/baz", value: "qux" }])).toEqual({ foo: "bar", baz: "qux" });
    expect(applyPatch({ foo: ["bar", "baz"] }, [{ op: "add", path: "/foo/1", value: "qux" }])).toEqual({ foo: ["bar", "qux", "baz"] });
    expect(applyPatch({ foo: ["bar"] }, [{ op: "add", path: "/foo/-", value: ["abc", "def"] }])).toEqual({ foo: ["bar", ["abc", "def"]] });
    expect(applyPatch({ baz: "qux", foo: "bar" }, [{ op: "remove", path: "/baz", value: "ignored" }])).toEqual({ foo: "bar" });
    expect(applyPatch({ foo: { bar: "baz", waldo: "fred" }, qux: { corge: "grault" } }, [{ op: "move", from: "/foo/waldo", path: "/qux/thud" }])).toEqual({ foo: { bar: "baz" }, qux: { corge: "grault", thud: "fred" } });
    expect(applyPatch({ foo: ["all", "grass", "cows", "eat"] }, [{ op: "move", from: "/foo/1", path: "/foo/3" }])).toEqual({ foo: ["all", "cows", "eat", "grass"] });
    expect(applyPatch({ "/": 9, "~1": 10 }, [{ op: "test", path: "/~01", value: 10 }, { op: "replace", path: "/~1", value: 8 }])).toEqual({ "/": 8, "~1": 10 });
    expect(applyPatch({ a: { b: [1, { c: 2 }] } }, [{ op: "test", path: "/a", value: { b: [1, { c: 2 }] } }])).toEqual({ a: { b: [1, { c: 2 }] } });
    expect(applyPatch({ a: 1 }, [{ op: "replace", path: "", value: [1] }])).toEqual([1]);
    const copied = applyPatch({ a: { n: 1 } }, [{ op: "copy", from: "/a", path: "/b" }, { op: "replace", path: "/b/n", value: 2 }]);
    expect(copied).toEqual({ a: { n: 1 }, b: { n: 2 } });
  });

  it("fails as a whole and leaves the input untouched", async () => {
    // @ts-expect-error challenge
    const { applyPatch } = await import("./ag-ui-event-protocol.js");
    const doc = { a: 1, list: [1, 2] };
    expect(() => applyPatch(doc, [{ op: "replace", path: "/a", value: 2 }, { op: "test", path: "/a", value: 1 }])).toThrow();
    expect(() => applyPatch(doc, [{ op: "add", path: "/missing/x", value: 1 }])).toThrow();
    expect(() => applyPatch(doc, [{ op: "add", path: "/list/3", value: 1 }])).toThrow();
    expect(() => applyPatch(doc, [{ op: "add", path: "/list/01", value: 1 }])).toThrow();
    expect(() => applyPatch(doc, [{ op: "remove", path: "/nope" }])).toThrow();
    expect(() => applyPatch({ a: { b: 1 } }, [{ op: "move", from: "/a", path: "/a/c" }])).toThrow();
    expect(() => applyPatch(doc, [{ op: "frobnicate", path: "/a" }])).toThrow();
    expect(doc).toEqual({ a: 1, list: [1, 2] });
  });
});
