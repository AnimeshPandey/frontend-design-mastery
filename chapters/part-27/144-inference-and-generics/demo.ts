import { readFileSync } from "node:fs";
import { join } from "node:path";
import { result, section, table } from "../../../lib/demo-format.js";
import { score, typecheck, type Probe } from "../../../lib/typecheck.js";

const source = readFileSync(join(import.meta.dirname, "inference-and-generics.ts"), "utf8");

const ok = (code: string): Probe => ({ code, wrong: false });
const bad = (code: string): Probe => ({ code, wrong: true });

/** One helper, the loose name, the generic name, and the calls made to both. */
type Case = [helper: string, loose: string, generic: string, calls: (fn: string) => Probe[]];

const CASES: Case[] = [
  [
    "pluck",
    "loosePluck",
    "pluck",
    (f) => [
      ok(`${f}([{ id: 1, name: "a" }], "name");`),
      bad(`${f}([{ id: 1, name: "a" }], "nmae");`),
      bad(`const n: number[] = ${f}([{ id: 1, name: "a" }], "name");`),
    ],
  ],
  [
    "event bus",
    "createLooseEmitter",
    "createEmitter",
    (f) => {
      const make = f === "createEmitter" ? `${f}<{ saved: { id: number } }>()` : `${f}()`;
      return [
        ok(`${make}.emit("saved", { id: 1 });`),
        bad(`${make}.emit("save", { id: 1 });`),
        bad(`${make}.emit("saved", { id: "1" });`),
        bad(`${make}.on("saved", (p) => p.uuid);`),
      ];
    },
  ],
  [
    "sort select",
    "looseSelect",
    "createSelect",
    (f) => [ok(`${f}(["asc", "desc"], "desc").read(null);`), bad(`${f}(["asc", "desc"], "dsc");`)],
  ],
  [
    "route table",
    "looseRoutes",
    "createRoutes",
    (f) => [ok(`${f}(["/", "/settings"]).to("/settings");`), bad(`${f}(["/", "/settings"]).to("/setings");`)],
  ],
  ["theme tokens", "annotatedTheme", "theme", (f) => [ok(`${f}.primary;`), bad(`${f}.primry;`)]],
];

section("MODEL: one set of calls, checked against loose and generic signatures");

section("[1/3] Wrong calls the compiler rejects");
let looseCaught = 0;
let genericCaught = 0;
let wrong = 0;
let falseAlarms = 0;
const rows = CASES.map(([helper, loose, generic, calls]) => {
  const l = score(source, loose, calls(loose));
  const g = score(source, generic, calls(generic));
  looseCaught += l.caught;
  genericCaught += g.caught;
  wrong += g.wrong;
  falseAlarms += l.falseAlarms + g.falseAlarms;
  return [helper, g.wrong, l.caught, g.caught];
});
table(["helper", "wrong calls", "loose rejects", "generic rejects"], rows);
console.log(`  Correct calls rejected by either version: ${falseAlarms}.`);

section("[2/3] What the compiler inferred, from its own declaration output");
const probe = [
  'import { annotatedTheme, createRoutes, looseSelect, pluck, theme } from "./subject.js";',
  'export const names = pluck([{ id: 1, name: "a" }], "name");',
  'export const routes = createRoutes(["/", "/settings"]).paths;',
  'export const typo = looseSelect(["asc", "desc"], "dsc").options;',
  "export const tokens = theme;",
  "export const flat = annotatedTheme;",
].join("\n");
const declared = typecheck({ "subject.ts": source, "use.ts": probe }).declarations["use.ts"]!;
const inferred = [...declared.matchAll(/export declare const (\w+): ([\s\S]*?);\n(?=export|$)/g)].map((m) => [
  m[1]!,
  m[2]!.replace(/\s+/g, " "),
]);
table(["binding", "inferred type"], inferred);

section("[3/3] What the numbers mean");
console.log("  A generic signature moves the check to the call site: apart from the event map, the caller writes no types and still gets errors.");

result([
  `loose signatures rejected ${looseCaught} of ${wrong} wrong calls; generic signatures rejected ${genericCaught} of ${wrong}.`,
  `correct calls rejected: ${falseAlarms}.`,
]);
