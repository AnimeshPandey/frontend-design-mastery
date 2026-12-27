import { result, section, table } from "../../../lib/demo-format.js";
import { buildProject } from "../../../lib/tsc.js";
import { consumerBreaks, lintExports, type Exports } from "./types-for-published-packages.js";

const ESM = 'export const greet = () => "hi";\n';
const CJS = 'exports.greet = () => "hi";\n';
const DTS = "export declare const greet: () => string;\n";

type Package = { name: string; json: { types?: string; exports: Exports }; files: Record<string, string> };

const BOTH = { "dist/index.js": ESM, "dist/index.cjs": CJS, "dist/index.d.ts": DTS };
const PACKAGES: Package[] = [
  { name: "no declarations", json: { exports: "./dist/index.js" }, files: { "dist/index.js": ESM } },
  {
    name: 'only a top level "types"',
    json: { types: "./types/index.d.ts", exports: "./dist/index.js" },
    files: { "dist/index.js": ESM, "types/index.d.ts": DTS },
  },
  {
    name: "one .d.ts for both formats",
    json: { exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js", require: "./dist/index.cjs" } } },
    files: BOTH,
  },
  {
    name: "a .d.ts and a .d.cts",
    json: {
      exports: {
        ".": {
          import: { types: "./dist/index.d.ts", default: "./dist/index.js" },
          require: { types: "./dist/index.d.cts", default: "./dist/index.cjs" },
        },
      },
    },
    files: { ...BOTH, "dist/index.d.cts": DTS },
  },
];

function consume(pkg: Package, kind: "import" | "require", module: string): string {
  const [name, source] =
    kind === "import"
      ? ["src/use.mts", 'import { greet } from "kit";\nexport const n: string = greet();\n']
      : ["src/use.cts", 'import kit = require("kit");\nexport const n: string = kit.greet();\n'];
  const files: Record<string, string> = {
    "tsconfig.json": JSON.stringify({ compilerOptions: { module, strict: true, noEmit: true, rootDir: "src" }, include: ["src"] }),
    "node_modules/kit/package.json": JSON.stringify({ name: "kit", type: "module", ...pkg.json }),
    [name!]: source!,
  };
  for (const [file, text] of Object.entries(pkg.files)) files[`node_modules/kit/${file}`] = text;
  const [error] = buildProject(7, files).errors;
  return error ? `TS${error.code}` : "typed";
}

section("MODEL: one tiny package, published four ways, then changed");

section("[1/3] What three users' compilers find");
table(
  ["layout", "import, nodenext", "require, nodenext", "require, node18", "lint of exports"],
  PACKAGES.map((pkg) => [
    pkg.name,
    consume(pkg, "import", "nodenext"),
    consume(pkg, "require", "nodenext"),
    consume(pkg, "require", "node18"),
    lintExports(pkg.json.exports).map((f) => f.problem).join(", ") || "clean",
  ]),
);

const BEFORE = [
  "export interface Options { retries?: number }",
  'export type State = "idle" | "busy";',
  "export interface Task { id: string; state: State }",
  "export declare function start(url: string, options?: Options): Task;",
  "",
].join("\n");

const HEAD = 'import { start, type Options, type State, type Task } from "./subject.js";';
const CONSUMER = [
  HEAD,
  'start("/a", { retries: 2 });',
  "export function label(s: State): string { switch (s) { case \"idle\": return \"-\"; case \"busy\": return \"...\"; default: { const rest: never = s; return rest; } } }",
  'export const fake: Task = { id: "1", state: "idle" };',
  'declare module "./subject.js" { interface Options { trace?: boolean } }',
  "export const open: (url: string) => Task = start;",
];
const change = (from: string, to: string) => BEFORE.replace(from, to);
const CHANGES: [string, string][] = [
  ["add an optional option", change("retries?: number", "retries?: number; signal?: AbortSignal")],
  ["add a required option", change("retries?: number", "retries?: number; key: string")],
  ["add a state to the union", change('"idle" | "busy"', '"idle" | "busy" | "failed"')],
  ["add a field to the result", change("state: State }", "state: State; at: number }")],
  ["interface to type alias", change("export interface Options { retries?: number }", "export type Options = { retries?: number };")],
  ["accept a URL object too", change("start(url: string,", "start(url: string | URL,")],
];
const KIND: Record<string, string> = {
  'start("/a"': "a call",
  "export function label": "an exhaustive switch",
  "export const fake": "a test double",
  "declare module": "an augmentation",
  "export const open": "passing the function on",
};
const describe = (line: string) => Object.entries(KIND).find(([start]) => line.startsWith(start))![1];

section("[2/3] The same consumer code against each new release");
const outcomes = CHANGES.map(([name, after]) => ({ name, broken: consumerBreaks(BEFORE, after, CONSUMER).map(describe) }));
table(["change", "what stops compiling"], outcomes.map((o) => [o.name, o.broken.join(", ") || "nothing"]));

section("[3/3] Version the release by what broke");
for (const o of outcomes) console.log(`  ${o.broken.length ? "major" : "minor"}  ${o.name}`);

const major = outcomes.filter((o) => o.broken.length).length;
result([
  "one shared .d.ts types ES module users and fails CommonJS users on node18.",
  `${major} of ${outcomes.length} changes broke the consumer, including ones that only add something.`,
]);
