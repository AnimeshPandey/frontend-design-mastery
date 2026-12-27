import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { buildProject } from "../../../lib/tsc.js";
import { consumerBreaks, lintExports, type Exports } from "./types-for-published-packages.js";

const ESM = 'export const greet = () => "hi";\n';
const CJS = 'exports.greet = () => "hi";\n';
const DTS = "export declare const greet: () => string;\n";

/** Compile one consumer of a package called `kit` and return the error codes. */
function install(pkg: object, files: Record<string, string>, consumer: "import" | "require", module = "nodenext") {
  const [name, source] =
    consumer === "import"
      ? ["src/use.mts", 'import { greet } from "kit";\nexport const n: string = greet();\n']
      : ["src/use.cts", 'import kit = require("kit");\nexport const n: string = kit.greet();\n'];
  const all: Record<string, string> = {
    "tsconfig.json": JSON.stringify({ compilerOptions: { module, strict: true, noEmit: true, rootDir: "src" }, include: ["src"] }),
    "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", ...pkg }),
    [name!]: source!,
  };
  for (const [file, text] of Object.entries(files)) all[`node_modules/kit/${file}`] = text;
  return buildProject(7, all).errors.map((e) => e.code);
}

describe("resolution", () => {
  it("ignores the top level types field once exports exists", () => {
    const pkg = { types: "./types/index.d.ts", exports: "./dist/index.js" };
    expect(install(pkg, { "dist/index.js": ESM, "types/index.d.ts": DTS }, "import")).toEqual([7016]);
  });

  it("lets a stale file beside the code beat a types condition listed later", () => {
    const stale = "export declare const greet: () => number;\n";
    const files = { "dist/index.js": ESM, "dist/index.d.ts": stale, "types/index.d.ts": DTS };
    const last = { default: "./dist/index.js", types: "./types/index.d.ts" };
    const first = { types: "./types/index.d.ts", default: "./dist/index.js" };
    expect(install({ exports: { ".": last } }, files, "import")).toEqual([2322]);
    expect(install({ exports: { ".": first } }, files, "import")).toEqual([]);
    expect(lintExports({ ".": last })).toEqual([{ at: 'exports["."]', problem: "types-not-first" }]);
    expect(lintExports({ ".": first })).toEqual([]);
  });

  it("shows one shared declaration file to CommonJS users as an ES module", () => {
    const exports: Exports = { ".": { types: "./dist/index.d.ts", import: "./dist/index.js", require: "./dist/index.cjs" } };
    const files = { "dist/index.js": ESM, "dist/index.cjs": CJS, "dist/index.d.ts": DTS };
    expect(install({ exports }, files, "require", "node18")).toEqual([1471]);
    expect(install({ exports }, files, "require", "nodenext")).toEqual([]);
    expect(lintExports(exports)).toEqual([{ at: 'exports["."]', problem: "types-shared-by-import-and-require" }]);
  });

  it("types both kinds of user when each branch has its own declarations", () => {
    const exports: Exports = {
      ".": {
        import: { types: "./dist/index.d.ts", default: "./dist/index.js" },
        require: { types: "./dist/index.d.cts", default: "./dist/index.cjs" },
      },
    };
    const files = { "dist/index.js": ESM, "dist/index.cjs": CJS, "dist/index.d.ts": DTS, "dist/index.d.cts": DTS };
    expect(install({ exports }, files, "import", "node18")).toEqual([]);
    expect(install({ exports }, files, "require", "node18")).toEqual([]);
    expect(lintExports(exports)).toEqual([]);
  });
});

describe("consumerBreaks", () => {
  const before = "export declare function open(url: string): void;\n";
  const after = "export declare function open(url: string, options: { retries: number }): void;\n";
  const call = ['import { open } from "./subject.js";', 'open("/a");'];

  it("reports the lines a release stops compiling", () => {
    expect(consumerBreaks(before, after, call)).toEqual(['open("/a");']);
    expect(consumerBreaks(after, before, call)).toEqual([]);
  });

  it("does not blame the release for a line that already failed", () => {
    expect(consumerBreaks(before, after, [...call, "open(1);"])).toEqual(['open("/a");']);
  });
});

it("property: the linter finds a late types condition at any depth", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed);
    const depth = rng.int(1, 5);
    let exports: Exports = { default: "./a.js", types: "./a.d.ts" };
    let at = "exports";
    for (let i = 0; i < depth; i++) exports = { [`./k${i}`]: exports };
    for (let i = depth - 1; i >= 0; i--) at += `["./k${i}"]`;
    expect(lintExports(exports)).toEqual([{ at, problem: "types-not-first" }]);
  }
});
