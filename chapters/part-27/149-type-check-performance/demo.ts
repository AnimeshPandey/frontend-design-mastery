import { result, section, table } from "../../../lib/demo-format.js";
import { tsc } from "../../../lib/tsc.js";
import { typecheck } from "../../../lib/typecheck.js";
import {
  combinations,
  formProgram,
  readDiagnostics,
  recursionProgram,
  templateProgram,
} from "./type-check-performance.js";

const measure = (files: Record<string, string>, flags: string[] = []) => {
  const { output, errors } = tsc(files, flags);
  return { ...readDiagnostics(output), errors };
};
const verdict = (errors: number[]) => (errors.length ? `error TS${errors[0]}` : "compiles");
const count = (n: number) => n.toLocaleString("en-US");
const empty = { "a.ts": "export {};\n" };

section("MODEL: what the compiler counts, for one program changed one way at a time");

section("[1/4] An empty program: the cost of declarations you did not write");
const libs = ["es2022", "es2022,dom"].flatMap((lib) =>
  [false, true].map((skip) => ({ lib, skip, ...measure(empty, ["--lib", lib, ...(skip ? ["--skipLibCheck"] : [])]) })),
);
table(
  ["lib", "skipLibCheck", "files", "types", "instantiations"],
  libs.map((r) => [r.lib, r.skip ? "on" : "off", r.files, count(r.types), count(r.instantiations)]),
);
const own = { "own.d.ts": "declare const config: MissingType;\n", ...empty };
console.log(`  a broken .d.ts you wrote: skipLibCheck off -> ${verdict(measure(own).errors)}, on -> ${verdict(measure(own, ["--skipLibCheck"]).errors)}`);

section("[2/4] Template types multiply");
const sizes = [10, 20, 40, 50];
const templates = sizes.map((n) => ({ n, ...measure({ "a.ts": templateProgram(n) }, ["--skipLibCheck"]) }));
table(
  ["literals per part", "combinations", "types", "result"],
  templates.map((r) => [r.n, count(combinations([r.n, r.n, r.n])), r.errors.length ? "gave up" : count(r.types), verdict(r.errors)]),
);

section("[3/4] Recursion: what the last line of the type does");
const rows = (["wrapped", "tail"] as const).flatMap((style) =>
  (style === "wrapped" ? [20, 47, 48] : [20, 47, 48, 999, 1000]).map((depth) => ({
    style,
    depth,
    ...measure({ "a.ts": recursionProgram(depth, style) }, ["--skipLibCheck"]),
  })),
);
table(
  ["style", "depth", "types", "result"],
  rows.map((r) => [r.style, r.depth, count(r.types), verdict(r.errors)]),
);

section("[4/4] Declaration output for two functions that return the same form");
const emitted = (style: "inferred" | "named") => typecheck({ "a.ts": formProgram(style) }).declarations["a.ts"]!;
table(
  ["return types", "times the address shape is written out", "characters in the .d.ts"],
  (["inferred", "named"] as const).map((style) => [style, emitted(style).match(/street: string/g)!.length, emitted(style).length]),
);

const dom = libs.filter((r) => r.lib === "es2022,dom");
result([
  `skipping library checks took an empty browser program from ${count(dom[0]!.types)} types to ${count(dom[1]!.types)}.`,
  "it also stopped reporting errors in your own .d.ts files.",
  "a template type of 125,000 combinations does not compile at all.",
]);
