import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  classifyState,
  derive,
  initialState,
  reduce,
  reduceDuplicated,
  runDuplicated,
  runOwned,
  script,
  staleFields,
  type Action,
  type DuplicatedState,
} from "./state-taxonomy-and-ownership.js";

function dup(actions: Action[]): DuplicatedState {
  return actions.reduce(reduceDuplicated, { ...initialState, copies: derive(initialState) });
}

describe("classifyState", () => {
  it("derivable beats every other trait", () => {
    expect(classifyState({ derivable: true, fromServer: true, shareableInLink: true })).toBe("derived");
  });

  it("falls through server, URL, draft, global, local", () => {
    expect(classifyState({ fromServer: true, shareableInLink: true })).toBe("server cache");
    expect(classifyState({ shareableInLink: true, unsavedUserInput: true })).toBe("URL");
    expect(classifyState({ unsavedUserInput: true, usedAcrossRoutes: true })).toBe("form draft");
    expect(classifyState({ usedAcrossRoutes: true })).toBe("global client");
    expect(classifyState({})).toBe("local UI");
  });
});

describe("duplicated copies", () => {
  const add: Action = { type: "add", title: "a" };

  it("renaming the selected item leaves the details copy stale", () => {
    const s = dup([add, { type: "select", id: 1 }, { type: "rename", id: 1, title: "b" }]);
    expect(staleFields(s.copies, derive(s))).toEqual(["selected"]);
  });

  it("removing an open item leaves the open count stale", () => {
    const s = dup([add, add, { type: "remove", id: 1 }]);
    expect(staleFields(s.copies, derive(s))).toEqual(["openCount"]);
  });

  it("toggling under a filter leaves the visible copy stale until the filter changes", () => {
    const s = dup([add, { type: "filter", filter: "open" }, { type: "toggle", id: 1 }]);
    expect(staleFields(s.copies, derive(s))).toEqual(["visible"]);
    const fixed = reduceDuplicated(s, { type: "filter", filter: "open" });
    expect(staleFields(fixed.copies, derive(fixed))).toEqual([]);
  });

  it("counts a desync when a copy goes stale, not on every stale action", () => {
    const r = runDuplicated([add, add, { type: "remove", id: 1 }, add, add]);
    expect(r).toMatchObject({ desyncs: 1, staleActions: 3 });
  });
});

describe("single owner", () => {
  it("never mutates the previous state", () => {
    const frozen = Object.freeze({ ...initialState, items: Object.freeze([]) as never });
    expect(() => reduce(frozen, { type: "add", title: "x" })).not.toThrow();
  });

  it("property: same source of truth as the duplicated model, and derived values are consistent", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const actions = script(mulberry32(seed), 60);
      const owned = runOwned(actions);
      const copied = runDuplicated(actions);
      expect(owned.desyncs).toBe(0);
      expect(copied.final.items).toEqual(owned.final.items);
      const v = derive(owned.final);
      expect(v.count).toBe(owned.final.items.length);
      expect(v.openCount).toBe(owned.final.items.filter((i) => !i.done).length);
      for (const i of v.visible) expect(owned.final.items).toContain(i);
      if (v.selected) expect(owned.final.items).toContain(v.selected);
    }
  });

  it("property: every script action targets a live item", () => {
    for (let seed = 1; seed <= 50; seed++) {
      let s = initialState;
      for (const a of script(mulberry32(seed), 60)) {
        if ("id" in a && a.id !== null) expect(s.items.some((i) => i.id === a.id)).toBe(true);
        s = reduce(s, a);
      }
    }
  });
});
