import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { buildProject } from "../../../lib/tsc.js";
import { upgradeNotes } from "./migrating-to-typescript-6-and-7.js";

const project = (options: object, source: string, extra: Record<string, string> = {}) => ({
  "tsconfig.json": JSON.stringify({ compilerOptions: { outDir: "out", ...options }, include: ["src"] }),
  "src/index.ts": source,
  ...extra,
});
const codes = (version: 5 | 7, files: Record<string, string>) => buildProject(version, files).errors.map((e) => e.code);
const ONE = "export const a = 1;\n";
const AMBIENT = { "node_modules/@types/build-env/index.d.ts": "declare const BUILD_ID: string;\n" };

describe("removed options", () => {
  const cases: [string, unknown, number][] = [
    ["target", "es5", 5108],
    ["downlevelIteration", true, 5102],
    ["moduleResolution", "node", 5108],
    ["baseUrl", ".", 5102],
    ["esModuleInterop", false, 5108],
    ["alwaysStrict", false, 5108],
  ];
  it.each(cases)("%s: %s builds on 5 and stops 7", (option, value, code) => {
    const options = { rootDir: "src", module: "commonjs", [option]: value };
    expect(codes(5, project(options, ONE))).toEqual([]);
    expect(codes(7, project(options, ONE))).toContain(code);
    expect(upgradeNotes(options).filter((n) => n.kind === "removed").map((n) => n.option)).toEqual([option]);
  });
});

describe("new defaults", () => {
  it("turns strict on", () => {
    const files = project({ rootDir: "src" }, "export const name: string = null;\n");
    expect(codes(5, files)).toEqual([]);
    expect(codes(7, files)).toEqual([2322]);
  });

  it("stops loading every @types package", () => {
    const files = project({ rootDir: "src" }, "export const id: string = BUILD_ID;\n", AMBIENT);
    expect(codes(5, files)).toEqual([]);
    expect(codes(7, files)).toEqual([2304]);
    expect(codes(7, project({ rootDir: "src", types: ["*"] }, "export const id: string = BUILD_ID;\n", AMBIENT))).toEqual([]);
  });

  it("moves the output when rootDir is not set", () => {
    const files = project({}, ONE);
    expect(Object.keys(buildProject(5, files).emitted)).toEqual(["index.js"]);
    const seven = buildProject(7, files);
    expect(Object.keys(seven.emitted)).toEqual(["src/index.js"]);
    expect(seven.errors.map((e) => e.code)).toEqual([5011]);
  });

  it("writes ES modules where it used to write CommonJS", () => {
    const files = project({ rootDir: "src" }, ONE);
    expect(buildProject(5, files).emitted["index.js"]).toContain("exports.a = 1;");
    expect(buildProject(7, files).emitted["index.js"]).toBe("export const a = 1;\n");
  });

  it("needs TypeScript 6 or newer for bundler resolution with commonjs", () => {
    const files = project({ rootDir: "src", module: "commonjs", moduleResolution: "bundler" }, ONE);
    expect(codes(5, files)).toEqual([5095]);
    expect(codes(7, files)).toEqual([]);
  });

  it("checks that a side effect import exists", () => {
    const files = project({ rootDir: "src" }, `import "./theme.css";\n${ONE}`);
    expect(codes(5, files)).toEqual([]);
    expect(codes(7, files)).toEqual([2882]);
  });
});

it("property: an option that is set is never reported as a new default", () => {
  const names = ["strict", "types", "rootDir", "module", "noUncheckedSideEffectImports"];
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed);
    const set = names.filter(() => rng.next() < 0.5);
    const options = Object.fromEntries(set.map((name) => [name, name === "module" ? "esnext" : false]));
    const reported = upgradeNotes(options).filter((n) => n.kind === "new default").map((n) => n.option);
    expect(reported).toEqual(names.filter((name) => !set.includes(name)));
  }
});
