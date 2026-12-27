import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { score, typecheck } from "../../../lib/typecheck.js";
import { buildPath, buildPathLoose, getters } from "./conditional-and-mapped-types.js";

const source = readFileSync(join(import.meta.dirname, "conditional-and-mapped-types.ts"), "utf8");

describe("buildPath", () => {
  it("fills each name once and encodes the value", () => {
    expect(buildPath("/users/:userId/posts/:postId", { userId: 7, postId: "a/b" })).toBe("/users/7/posts/a%2Fb");
    expect(buildPath("/health")).toBe("/health");
  });

  it("puts the word undefined in the URL when nothing checks the call", () => {
    expect(buildPathLoose("/users/:userId", { userid: 7 })).toBe("/users/undefined");
  });

  it("refuses dot segments, which encoding keeps and URL parsing resolves", () => {
    const unguarded = `/users/${encodeURIComponent("..")}/posts/1`;
    expect(new URL(unguarded, "https://app.test").pathname).toBe("/posts/1");
    expect(() => buildPath("/users/:userId/posts/:postId", { userId: "..", postId: 1 })).toThrow(RangeError);
    expect(buildPath("/files/:name", { name: "a..b" })).toBe("/files/a..b");
  });

  it("is checked against the path's own text", () => {
    const s = score(source, "buildPath", [
      { code: 'buildPath("/users/:userId", { userId: 7 });', wrong: false },
      { code: 'buildPath("/health");', wrong: false },
      { code: 'buildPath("/users/:userId", { userid: 7 });', wrong: true },
      { code: 'buildPath("/users/:userId");', wrong: true },
      { code: 'buildPath("/health", { userId: 7 });', wrong: true },
    ]);
    expect(s).toEqual({ caught: 3, wrong: 3, falseAlarms: 0 });
  });

  it("cannot check a path typed as string", () => {
    const s = score(source, "buildPath", [
      { code: 'const config: string = "/users/:id"; buildPath(config);', wrong: true },
    ]);
    expect(s).toEqual({ caught: 0, wrong: 1, falseAlarms: 0 });
  });

  it("asks for the names of every member when the path is a union", () => {
    const s = score(source, "buildPath", [
      { code: 'declare const p: "/a/:x" | "/b/:y"; buildPath(p, { x: 1, y: 2 });', wrong: false },
      { code: 'declare const q: "/a/:x" | "/b/:y"; buildPath(q, { x: 1 });', wrong: true },
    ]);
    expect(s).toEqual({ caught: 1, wrong: 1, falseAlarms: 0 });
  });
});

describe("distribution", () => {
  it("treats never as an empty union unless it is wrapped", () => {
    const use = [
      'import { type IsNever, type IsNeverNaive } from "./subject.js";',
      "declare function value<T>(): T;",
      "export const wrapped = value<IsNever<never>>();",
      "export const naive = value<IsNeverNaive<never>>();",
    ].join("\n");
    const { declarations } = typecheck({ "subject.ts": source, "use.ts": use });
    expect(declarations["use.ts"]).toContain("wrapped: true");
    expect(declarations["use.ts"]).toContain("naive: never");
  });

  it("gives string[] | number[] when distributed and a mixed array when not", () => {
    const s = score(source, "type ToArray, type ToArrayOfAll", [
      { code: 'export const a: ToArrayOfAll<string | number> = ["x", 1];', wrong: false },
      { code: 'export const b: ToArray<string | number> = ["x", 1];', wrong: true },
    ]);
    expect(s).toEqual({ caught: 1, wrong: 1, falseAlarms: 0 });
  });
});

describe("mapped types over keyof", () => {
  it("keeps optional and readonly modifiers", () => {
    const setup = "type Box<T> = { [K in keyof T]: T[K][] }; type In = { readonly a?: string };";
    const s = score(source, "type ToArray", [
      { code: `${setup} export const empty: Box<In> = {};`, wrong: false },
    ]);
    const t = score(source, "type ToArray", [
      { code: 'type Box<T> = { [K in keyof T]: T[K][] }; declare const b: Box<{ readonly a: string }>; b.a = [];', wrong: true },
    ]);
    expect([s.falseAlarms, t.caught]).toEqual([0, 1]);
  });
});

describe("getters", () => {
  it("renames every key and keeps its type", () => {
    const api = getters({ name: "Ada", age: 36 });
    expect([api.getName(), api.getAge()]).toEqual(["Ada", 36]);
    const s = score(source, "getters", [
      { code: 'export const n: string = getters({ name: "Ada" }).getName();', wrong: false },
      { code: 'export const m: number = getters({ name: "Ada" }).getName();', wrong: true },
    ]);
    expect(s).toEqual({ caught: 1, wrong: 1, falseAlarms: 0 });
  });
});

it("property: no value can add a segment to the path, and each decodes back", () => {
  const alphabet = ["a", "7", "/", "?", "#", "%", " ", ".", "é"];
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed);
    const word = () => Array.from({ length: rng.int(1, 8) }, () => alphabet[rng.int(0, alphabet.length - 1)]).join("");
    const values = { userId: word(), postId: word() };
    if (Object.values(values).some((v) => v === "." || v === "..")) {
      expect(() => buildPath("/users/:userId/posts/:postId", values)).toThrow(RangeError);
      continue;
    }
    const parts = buildPath("/users/:userId/posts/:postId", values).split("/");
    expect(parts).toHaveLength(5);
    expect([decodeURIComponent(parts[2]!), decodeURIComponent(parts[4]!)]).toEqual([values.userId, values.postId]);
  }
});
