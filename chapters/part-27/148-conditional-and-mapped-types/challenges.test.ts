import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { score } from "../../../lib/typecheck.js";

const source = () => readFileSync(join(import.meta.dirname, "conditional-and-mapped-types.ts"), "utf8");

describe("Challenge 1: createDispatcher", () => {
  it("calls the matching handler and ignores events nobody handles", async () => {
    // @ts-expect-error challenge
    const { createDispatcher } = await import("./conditional-and-mapped-types.js");
    const seen: string[] = [];
    const dispatch = createDispatcher({ onSave: (p: { id: number }) => seen.push(`save ${p.id}`) });
    dispatch("save", { id: 1 });
    dispatch("close", undefined);
    expect(seen).toEqual(["save 1"]);
  });

  it("derives handler names and payload types from the event map", () => {
    const s = score(source(), "createDispatcher", [
      { code: 'createDispatcher<{ save: { id: number } }>({ onSave: (p) => p.id.toFixed() })("save", { id: 1 });', wrong: false },
      { code: "createDispatcher<{ save: { id: number } }>({ onsave: () => {} });", wrong: true },
      { code: 'createDispatcher<{ save: { id: number } }>({})("sav", { id: 1 });', wrong: true },
      { code: 'createDispatcher<{ save: { id: number }; open: string }>({})("save", "x");', wrong: true },
      { code: "createDispatcher<{ save: { id: number } }>({ onSave: (p) => p.toFixed() });", wrong: true },
    ]);
    expect(s).toEqual({ caught: 4, wrong: 4, falseAlarms: 0 });
  });
});

describe("Challenge 2: getPath", () => {
  it("reads a value by its dotted path", async () => {
    // @ts-expect-error challenge
    const { getPath } = await import("./conditional-and-mapped-types.js");
    const state = { user: { name: "Ada", address: { city: "Pune" } } };
    expect(getPath(state, "user.address.city")).toBe("Pune");
    expect(getPath(state, "user.name")).toBe("Ada");
  });

  it("types the result and rejects a path that does not exist", () => {
    const s = score(source(), "getPath", [
      { code: 'export const a: number = getPath({ user: { age: 1 } }, "user.age");', wrong: false },
      { code: 'export const c: { age: number } = getPath({ user: { age: 1 } }, "user");', wrong: false },
      { code: 'export const b: string = getPath({ user: { age: 1 } }, "user.age");', wrong: true },
      { code: 'getPath({ user: { age: 1 } }, "user.agee");', wrong: true },
    ]);
    expect(s).toEqual({ caught: 2, wrong: 2, falseAlarms: 0 });
  });
});
