import { result, section, table } from "../../../lib/demo-format.js";
import { buildProject } from "../../../lib/tsc.js";
import { upgradeNotes } from "./migrating-to-typescript-6-and-7.js";

/** A frontend library's settings from a few years ago. */
const OLD = {
  target: "es5",
  module: "commonjs",
  moduleResolution: "node",
  baseUrl: "src",
  paths: { "@app/*": ["app/*"] },
  downlevelIteration: true,
  esModuleInterop: false,
};
/** The same project, with every note applied and old behaviour kept. */
const NEW = {
  target: "es2022",
  module: "commonjs",
  moduleResolution: "bundler",
  paths: { "@app/*": ["./src/app/*"] },
  rootDir: "src",
  strict: false,
  types: ["build-env"],
  noUncheckedSideEffectImports: false,
};

const project = (options: object) => ({
  "tsconfig.json": JSON.stringify({ compilerOptions: { outDir: "out", ...options }, include: ["src"] }),
  "node_modules/@types/build-env/index.d.ts": "declare const BUILD_ID: string;\n",
  "src/app/name.ts": 'export const name: string = "shop";\n',
  "src/index.ts": [
    'import { name } from "@app/name";',
    "let owner: string = null;",
    "export const label = `${name}@${BUILD_ID}:${owner}`;",
    "",
  ].join("\n"),
});

const summary = (version: 5 | 7, options: object) => {
  const built = buildProject(version, project(options));
  const entry = Object.keys(built.emitted).find((f) => f.endsWith("index.js")) ?? "none";
  const format = built.emitted[entry]?.includes("require(") ? "CommonJS" : "ES module";
  return { built, row: [built.errors.length ? [...new Set(built.errors.map((e) => `TS${e.code}`))].join(" ") : "none", entry, format] };
};

section("MODEL: one old tsconfig, two compilers");

section("[1/3] What the notes say about it");
const notes = upgradeNotes(OLD);
table(["option", "kind", "what to do"], notes.map((n) => [n.option, n.kind, n.fix]));

section("[2/3] The same project built by each compiler");
const runs = [
  { compiler: "5.x", config: "old", ...summary(5, OLD) },
  { compiler: "7.1", config: "old", ...summary(7, OLD) },
  { compiler: "5.x", config: "changed", ...summary(5, NEW) },
  { compiler: "7.1", config: "changed", ...summary(7, NEW) },
];
table(["compiler", "tsconfig", "errors", "entry written", "format"], runs.map((r) => [r.compiler, r.config, ...r.row]));

section("[3/3] What TypeScript 7 said about the old one");
for (const e of runs[1]!.built.errors) console.log(`  TS${e.code} ${e.message.split(". ")[0]!.replace(/\.$/, "")}`);

const removed = notes.filter((n) => n.kind === "removed").length;
result([
  `TypeScript 5 built the old settings; TypeScript 7 refused ${removed} of them.`,
  "with the notes applied, 7.1 builds it clean and still writes CommonJS.",
  "TypeScript 5 rejects that config (TS5095), so upgrade first and then change it.",
]);
