import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { score } from "../../../lib/typecheck.js";
import { createEmitter, createRoutes, createSelect, pluck } from "./inference-and-generics.js";

const source = readFileSync(join(import.meta.dirname, "inference-and-generics.ts"), "utf8");

describe("run time", () => {
  it("plucks one property from every row", () => {
    expect(pluck([{ id: 1 }, { id: 2 }], "id")).toEqual([1, 2]);
  });

  it("delivers events until the handler unsubscribes", () => {
    const bus = createEmitter<{ saved: { id: number } }>();
    const seen: number[] = [];
    const off = bus.on("saved", (p) => seen.push(p.id));
    bus.emit("saved", { id: 1 });
    off();
    bus.emit("saved", { id: 2 });
    expect(seen).toEqual([1]);
  });

  it("falls back when the raw value is not an option", () => {
    const sort = createSelect(["asc", "desc"], "desc");
    expect(sort.read("asc")).toBe("asc");
    expect(sort.read("sideways")).toBe("desc");
    expect(sort.read(null)).toBe("desc");
  });

  it("keeps the route list it was given", () => {
    expect(createRoutes(["/", "/settings"]).paths).toEqual(["/", "/settings"]);
  });
});

describe("compile time", () => {
  it("accepts correct calls and rejects wrong ones", () => {
    const s = score(source, "pluck, createSelect", [
      { code: 'pluck([{ id: 1 }], "id").map((n) => n.toFixed());', wrong: false },
      { code: 'createSelect(["a", "b"], "a");', wrong: false },
      { code: 'pluck([{ id: 1 }], "nope");', wrong: true },
      { code: 'createSelect(["a", "b"], "c");', wrong: true },
    ]);
    expect(s).toEqual({ caught: 2, wrong: 2, falseAlarms: 0 });
  });
});

it("property: a select reads back an option or the fallback for any stored string", () => {
  const options = ["asc", "desc", "none"] as const;
  const alphabet = ["asc", "desc", "none", "ASC", "", " asc", "null"];
  for (let seed = 1; seed <= 40; seed++) {
    const rng = mulberry32(seed);
    const select = createSelect(options, "none");
    for (let n = 0; n < 20; n++) {
      const raw = alphabet[rng.int(0, alphabet.length - 1)]!;
      const known = (options as readonly string[]).includes(raw);
      expect(select.read(raw)).toBe(known ? raw : "none");
    }
  }
});
