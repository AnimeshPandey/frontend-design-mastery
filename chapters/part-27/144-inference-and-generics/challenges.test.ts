import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { score } from "../../../lib/typecheck.js";

const source = () => readFileSync(join(import.meta.dirname, "inference-and-generics.ts"), "utf8");
const users = '[{ name: "Ada", role: "admin" as const }, { name: "Lin", role: "viewer" as const }]';

describe("Challenge 1: groupBy", () => {
  it("groups rows by the key function", async () => {
    // @ts-expect-error challenge
    const { groupBy } = await import("./inference-and-generics.js");
    expect(groupBy([1, 2, 3, 4], (n: number) => (n % 2 ? "odd" : "even"))).toEqual({
      odd: [1, 3],
      even: [2, 4],
    });
    expect(groupBy([], () => "x")).toEqual({});
  });

  it("infers the row and the key, so impossible groups and wrong properties do not compile", () => {
    const call = `groupBy(${users}, (u) => u.role)`;
    const s = score(source(), "groupBy", [
      { code: `${call}.admin?.map((u) => u.name.toUpperCase());`, wrong: false },
      { code: `${call}.viewer?.length;`, wrong: false },
      { code: `${call}.owner;`, wrong: true },
      { code: `groupBy(${users}, (u) => u.rank);`, wrong: true },
      { code: `${call}.admin?.map((u) => u.email);`, wrong: true },
      { code: `${call}.admin.length;`, wrong: true },
    ]);
    expect(s).toEqual({ caught: 4, wrong: 4, falseAlarms: 0 });
  });
});

describe("Challenge 2: createStore", () => {
  it("reads and writes values", async () => {
    // @ts-expect-error challenge
    const { createStore } = await import("./inference-and-generics.js");
    const initial = { count: 0, theme: "light" };
    const store = createStore(initial);
    store.set("count", 2);
    expect(store.get("count")).toBe(2);
    expect(initial.count).toBe(0);
  });

  it("rejects unknown keys and values of the wrong type", () => {
    const store = 'createStore({ count: 0, theme: "light" })';
    const s = score(source(), "createStore", [
      { code: `${store}.set("count", 1);`, wrong: false },
      { code: `${store}.get("theme").toUpperCase();`, wrong: false },
      { code: `${store}.set("count", "1");`, wrong: true },
      { code: `${store}.set("size", 1);`, wrong: true },
      { code: `${store}.get("count").toUpperCase();`, wrong: true },
    ]);
    expect(s).toEqual({ caught: 3, wrong: 3, falseAlarms: 0 });
  });
});
