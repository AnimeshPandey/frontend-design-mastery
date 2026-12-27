import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { score } from "../../../lib/typecheck.js";

const source = () => readFileSync(join(import.meta.dirname, "type-check-performance.ts"), "utf8");

describe("Challenge 1: repeat", () => {
  it("repeats the text", async () => {
    // @ts-expect-error challenge
    const { repeat } = await import("./type-check-performance.js");
    expect(repeat("ab", 3)).toBe("ababab");
    expect(repeat("x", 500)).toHaveLength(500);
  });

  it("types the result, including a count of 500 and a count known only at run time", () => {
    const s = score(source(), "repeat", [
      { code: 'export const a: "ababab" = repeat("ab", 3);', wrong: false },
      { code: 'export const b: number = repeat("x", 500).length;', wrong: false },
      { code: 'export const c: "xx" = repeat("x", 3);', wrong: true },
      { code: 'declare const n: number; export const d: "" = repeat("x", n);', wrong: true },
    ]);
    expect(s).toEqual({ caught: 2, wrong: 2, falseAlarms: 0 });
  });
});

describe("Challenge 2: parseSku", () => {
  it("accepts only a known colour and size", async () => {
    // @ts-expect-error challenge
    const { parseSku } = await import("./type-check-performance.js");
    expect(parseSku("red-s")).toBe("red-s");
    for (const bad of ["red", "pink-s", "red-xl", "red-s-s", ""]) expect(parseSku(bad)).toBeUndefined();
  });

  it("returns a type that a plain string is not, without listing every combination", () => {
    const s = score(source(), "parseSku, type Sku", [
      { code: 'export const a: Sku | undefined = parseSku("red-s");', wrong: false },
      { code: "export const b = (sku: Sku): string => sku;", wrong: false },
      { code: 'export const c: Sku = "red-s";', wrong: true },
    ]);
    expect(s).toEqual({ caught: 1, wrong: 1, falseAlarms: 0 });
  });
});
