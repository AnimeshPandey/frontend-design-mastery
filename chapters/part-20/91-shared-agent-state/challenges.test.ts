import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { type Op, applyPatch } from "./shared-agent-state.js";

const base = { title: "Plan", tasks: ["A", "B", "C", "D"].map((id) => ({ id, done: false })) };
const ids = (doc: typeof base) => doc.tasks.map((t) => `${t.id}${t.done ? "*" : ""}`).join(",");
const merge = (rebase: (l: Op[], r: Op[]) => Op[], local: Op[], remote: Op[]) => {
  const afterRemote = applyPatch(base, remote);
  expect(afterRemote.error).toBeUndefined();
  const out = applyPatch(afterRemote.doc, rebase(local, remote));
  expect(out.error).toBeUndefined();
  return ids(out.doc);
};
const X = { id: "X", done: false };
const Y = { id: "Y", done: false };

describe("Challenge 1 — rebase the user's unsent edits over the agent's patch", () => {
  it("shifts, drops and orders positional ops so they still mean what the user meant", async () => {
    // @ts-expect-error challenge
    const { rebase } = await import("./shared-agent-state.js");
    expect(rebase([{ op: "replace", path: "/tasks/2/done", value: true }], [{ op: "add", path: "/tasks/0", value: X }])).toEqual([{ op: "replace", path: "/tasks/3/done", value: true }]);
    expect(rebase([{ op: "replace", path: "/tasks/1/done", value: true }, { op: "replace", path: "/tasks/3/done", value: true }], [{ op: "remove", path: "/tasks/1" }])).toEqual([{ op: "replace", path: "/tasks/2/done", value: true }]);
    expect(rebase([{ op: "replace", path: "/title", value: "Mine" }], [{ op: "remove", path: "/tasks/0" }])).toEqual([{ op: "replace", path: "/title", value: "Mine" }]);
    expect(merge(rebase, [{ op: "add", path: "/tasks/1", value: Y }], [{ op: "add", path: "/tasks/1", value: X }])).toBe("A,X,Y,B,C,D");
    expect(merge(rebase, [{ op: "add", path: "/tasks/1", value: Y }], [{ op: "remove", path: "/tasks/1" }])).toBe("A,Y,C,D");
    expect(merge(rebase, [{ op: "add", path: "/tasks/-", value: Y }], [{ op: "add", path: "/tasks/-", value: X }])).toBe("A,B,C,D,X,Y");
  });

  it("accounts for the user's own earlier edits when placing later ones", async () => {
    // @ts-expect-error challenge
    const { rebase } = await import("./shared-agent-state.js");
    expect(merge(rebase, [{ op: "add", path: "/tasks/0", value: Y }, { op: "replace", path: "/tasks/3/done", value: true }], [{ op: "remove", path: "/tasks/2" }])).toBe("Y,A,B,D");
    expect(merge(rebase, [{ op: "remove", path: "/tasks/0" }, { op: "replace", path: "/tasks/0/done", value: true }], [{ op: "add", path: "/tasks/1", value: X }])).toBe("X,B*,C,D");
    expect(merge(rebase, [{ op: "replace", path: "/tasks/2/done", value: true }], [{ op: "add", path: "/tasks/0", value: X }, { op: "remove", path: "/tasks/1" }, { op: "add", path: "/tasks/3", value: Y }])).toBe("X,B,C*,Y,D");
  });
});

const randomJson = (rng: ReturnType<typeof mulberry32>, depth: number): unknown => {
  const r = rng.int(0, depth > 2 ? 3 : 5);
  if (r === 0) return rng.int(0, 3);
  if (r === 1) return ["a", "b", "x/y", "~"][rng.int(0, 3)];
  if (r === 2) return rng.int(0, 1) === 1;
  if (r === 3) return null;
  if (r === 4) return Array.from({ length: rng.int(0, 3) }, () => randomJson(rng, depth + 1));
  return Object.fromEntries(Array.from({ length: rng.int(0, 3) }, () => [["k", "m", "a/b", "t~"][rng.int(0, 3)]!, randomJson(rng, depth + 1)]));
};

describe("Challenge 2 — diff two states into a minimal patch", () => {
  it("emits one op per changed leaf, escaping keys, with arrays compared by index", async () => {
    // @ts-expect-error challenge
    const { diff } = await import("./shared-agent-state.js");
    expect(diff({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 2 } })).toEqual([]);
    expect(diff({ a: 1, b: { c: 2, d: 3 } }, { a: 1, b: { c: 5, d: 3 } })).toEqual([{ op: "replace", path: "/b/c", value: 5 }]);
    expect(diff({ "a/b": 1, "t~": 1 }, { "a/b": 2 })).toEqual([{ op: "replace", path: "/a~1b", value: 2 }, { op: "remove", path: "/t~0" }]);
    expect(diff({ l: [1, 2, 3] }, { l: [1, 9] })).toEqual([{ op: "replace", path: "/l/1", value: 9 }, { op: "remove", path: "/l/2" }]);
    expect(diff({ l: [1] }, { l: [1, 2, 3] })).toEqual([{ op: "add", path: "/l/-", value: 2 }, { op: "add", path: "/l/-", value: 3 }]);
    expect(diff({ a: { b: 1 } }, { a: [1] })).toEqual([{ op: "replace", path: "/a", value: [1] }]);
    expect(diff({}, { n: null })).toEqual([{ op: "add", path: "/n", value: null }]);
  });

  it("property: applying diff(a, b) to a always gives b", async () => {
    // @ts-expect-error challenge
    const { diff } = await import("./shared-agent-state.js");
    const rng = mulberry32(91);
    for (let i = 0; i < 300; i++) {
      const a = { root: randomJson(rng, 0) };
      const b = { root: randomJson(rng, 0) };
      const out = applyPatch(a, diff(a, b));
      expect(out.error).toBeUndefined();
      expect(out.doc).toEqual(b);
      expect(diff(a, structuredClone(a))).toEqual([]);
    }
  });
});
