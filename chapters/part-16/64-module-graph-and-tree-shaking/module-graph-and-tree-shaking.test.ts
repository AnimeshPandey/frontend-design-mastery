import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { app, bundle, instances, makeLibrary, resolveEntry, type Mod } from "./module-graph-and-tree-shaking.js";

const lib = (field: boolean | string[]) => makeLibrary(["A", "B", "C"], 10, field);

describe("bundle", () => {
  it("includes every re-exported module when the library may have side effects", () => {
    const b = bundle([...lib(true), app([{ from: "ui", names: ["A"] }], 0)], "app");
    expect(b.included.sort()).toEqual(["app", "ui", "ui/a", "ui/b", "ui/c"]);
    expect(b.bytes).toBe(330);
  });

  it("keeps only the used component when the library declares sideEffects: false", () => {
    const b = bundle([...lib(false), app([{ from: "ui", names: ["B"] }], 0)], "app");
    expect(b.included.sort()).toEqual(["app", "ui/b"]);
    expect(b.reached).toHaveLength(5);
  });

  it("follows a module's own imports only once it is included", () => {
    const mods: Mod[] = [
      app([{ from: "x", names: ["x"] }], 0),
      { id: "x", size: 1, exports: ["x"], sideEffects: false, imports: [{ from: "y", names: ["y"] }] },
      { id: "y", size: 1, exports: ["y"], sideEffects: false, imports: [] },
      { id: "z", size: 1, exports: ["z"], sideEffects: false, imports: [{ from: "y", names: ["y"] }] },
    ];
    expect(bundle(mods, "app").included.sort()).toEqual(["app", "x", "y"]);
  });

  it("throws on an import nothing provides", () => {
    expect(() => bundle([app([{ from: "nope", names: [] }])], "app")).toThrow("unresolved import nope");
  });

  it("property: sideEffects: false never bundles more, and always keeps every used component", () => {
    const names = Array.from({ length: 30 }, (_, i) => `C${i}`);
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const used = [...new Set(Array.from({ length: rng.int(1, 10) }, () => names[rng.int(0, 29)]!))];
      const entry = app([{ from: "ui", names: used }], 0);
      const loose = bundle([...makeLibrary(names, 100, true), entry], "app");
      const tight = bundle([...makeLibrary(names, 100, false), entry], "app");
      const kept = used.every((n) => tight.included.includes(`ui/${n.toLowerCase()}`));
      if (tight.bytes > loose.bytes || !kept || tight.bytes !== used.length * 100) throw new Error(`seed ${seed}`);
    }
  });
});

describe("package entry points", () => {
  it("resolves conditions in object order, falling back to default", () => {
    expect(resolveEntry({ import: "./a.mjs", default: "./a.cjs" }, "require")).toBe("./a.cjs");
    expect(() => resolveEntry({ import: "./a.mjs" }, "require")).toThrow();
  });

  it("counts one copy per distinct file, after following wrappers", () => {
    const dual = { import: "./i.mjs", require: "./i.cjs" };
    expect(instances(dual, ["import", "require"])).toBe(2);
    expect(instances(dual, ["import", "import"])).toBe(1);
    expect(instances(dual, ["import", "require"], { "./i.mjs": "./i.cjs" })).toBe(1);
  });
});
