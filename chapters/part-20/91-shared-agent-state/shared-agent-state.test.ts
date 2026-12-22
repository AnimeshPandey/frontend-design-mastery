import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { type Episode, STRATEGIES, applyPatch, episode, halfApplied, play } from "./shared-agent-state.js";

const plan = [
  { id: "t1", title: "A", done: false, budget: 100 },
  { id: "t2", title: "B", done: false, budget: 200 },
];

describe("shared agent state", () => {
  it("applies patches atomically, or op by op when asked", () => {
    const ops = [{ op: "replace" as const, path: "/a", value: 2 }, { op: "test" as const, path: "/b", value: 9 }];
    expect(applyPatch({ a: 1, b: 1 }, ops)).toEqual({ doc: { a: 1, b: 1 }, error: "test failed at /b" });
    expect(applyPatch({ a: 1, b: 1 }, ops, false).doc).toEqual({ a: 2, b: 1 });
    expect(applyPatch({ l: [1] }, [{ op: "replace", path: "/l/1", value: 2 }]).error).toBe("no index /l/1");
    expect(applyPatch({ l: [1] }, [{ op: "add", path: "/l/-", value: 2 }]).doc).toEqual({ l: [1, 2] });
  });

  it("an insert above the agent's target shifts a positional write onto the wrong task", () => {
    const ep: Episode = {
      plan,
      events: [
        { t: 0.1, who: "user", edit: { kind: "insert", task: { id: "u1", title: "Mine", done: false, budget: 50 }, index: 0 } },
        { t: 0.2, who: "agent", intent: { kind: "done", id: "t2" } },
      ],
    };
    expect(play(ep, "positional paths")).toMatchObject({ wrongTask: 1, final: [{ id: "u1" }, { id: "t1", done: true }, { id: "t2", done: false }] });
    expect(play(ep, "positional paths with test ops")).toMatchObject({ wrongTask: 0, rejected: 1 });
    expect(play(ep, "keyed by id with test ops")).toMatchObject({ wrongTask: 0, rejected: 0, final: [{ id: "u1" }, { id: "t1", done: false }, { id: "t2", done: true }] });
    expect(play(ep, "agent snapshot at the end")).toMatchObject({ lost: 1, final: [{ id: "t1" }, { id: "t2", done: true }] });
  });

  it("property: guarded clients never write the wrong task or overwrite silently, keyed state keeps every user insert, and atomic patches keep the budget", { timeout: 20_000 }, () => {
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      for (let n = 0; n < 20; n++) {
        const ep = episode(rng, n);
        for (const s of ["positional paths with test ops", "keyed by id with test ops"] as const) expect(play(ep, s)).toMatchObject({ wrongTask: 0, overwritten: 0, lost: 0 });
        const inserted = ep.events.flatMap((e) => (e.who === "user" && e.edit.kind === "insert" ? [e.edit.task.id] : []));
        const ids = play(ep, "keyed by id with test ops").final.map((t) => t.id);
        for (const id of inserted) expect(ids).toContain(id);
        expect(halfApplied(ep, true).drift).toBe(0);
        const calm: Episode = { plan: ep.plan, events: ep.events.filter((e) => e.who === "agent") };
        const finals = STRATEGIES.map((s) => play(calm, s).final);
        for (const f of finals) expect(f).toEqual(finals[2]);
      }
    }
  });
});

describe("applyPatch test op", () => {
  it("compares objects regardless of key order, arrays in order (RFC 6902 §4.6)", () => {
    const doc = { a: { x: 1, y: [1, { z: 2, w: 3 }] } };
    expect(applyPatch(doc, [{ op: "test", path: "/a", value: { y: [1, { w: 3, z: 2 }], x: 1 } }]).error).toBeUndefined();
    expect(applyPatch(doc, [{ op: "test", path: "/a", value: { x: 1, y: [{ z: 2, w: 3 }, 1] } }]).error).toBe("test failed at /a");
    expect(applyPatch(doc, [{ op: "test", path: "/a", value: { x: 1 } }]).error).toBe("test failed at /a");
  });
});
