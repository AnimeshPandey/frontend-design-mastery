import { readFileSync } from "node:fs";
import { join } from "node:path";
import { result, section, table } from "../../../lib/demo-format.js";
import { typecheck } from "../../../lib/typecheck.js";
import { buildPath, buildPathLoose } from "./conditional-and-mapped-types.js";

const source = readFileSync(join(import.meta.dirname, "conditional-and-mapped-types.ts"), "utf8");
const ROUTE = "/users/:userId/posts/:postId";

const CALLS: { name: string; path: string; params?: Record<string, string | number> }[] = [
  { name: "correct", path: ROUTE, params: { userId: 7, postId: 3 } },
  { name: "name misspelt", path: ROUTE, params: { userid: 7, postId: 3 } },
  { name: "value missing", path: ROUTE, params: { userId: 7 } },
  { name: "extra value", path: ROUTE, params: { userId: 7, postId: 3, tab: "bio" } },
  { name: "nothing passed", path: ROUTE },
  { name: "value for a fixed path", path: "/health", params: { userId: 7 } },
];

/** One probe per line after the import; returns the set of rejected probe numbers. */
function rejected(fn: string, calls: string[]): Set<number> {
  const use = [`import { ${fn} } from "./subject.js";`, ...calls].join("\n");
  const { findings } = typecheck({ "subject.ts": source, "use.ts": use });
  return new Set(findings.map((f) => f.line - 2));
}

const written = CALLS.map((c) => `(${JSON.stringify(c.path)}${c.params ? `, ${JSON.stringify(c.params)}` : ""});`);
const loose = rejected("buildPathLoose", written.map((args) => `buildPathLoose${args}`));
const typed = rejected("buildPath", written.map((args) => `buildPath${args}`));

section("MODEL: one URL builder, typed two ways");

section("[1/3] Six calls: what the loose builder sends, and which compiler rejects it");
const verdict = (set: Set<number>, i: number) => (set.has(i) ? "rejected" : "accepted");
table(
  ["call", "URL sent by the loose one", "loose type", "path type"],
  CALLS.map((c, i) => [c.name, buildPathLoose(c.path, c.params), verdict(loose, i), verdict(typed, i)]),
);

section("[2/3] What the compiler works out from the text");
const use = [
  'import { type ParamNames, type Getters, type IsNever, type IsNeverNaive } from "./subject.js";',
  "type Show<T> = T extends unknown ? T : never;",
  "declare function value<T>(): T;",
  `export const names = value<Show<ParamNames<"${ROUTE}">>>();`,
  'export const fixed = value<ParamNames<"/health">>();',
  'export const keys = value<Show<keyof Getters<{ name: string; age: number }>>>();',
  "export const wrapped = value<IsNever<never>>();",
  "export const naive = value<IsNeverNaive<never>>();",
].join("\n");
const declared = typecheck({ "subject.ts": source, "use.ts": use }).declarations["use.ts"]!;
const label: Record<string, string> = {
  names: `ParamNames<"${ROUTE}">`,
  fixed: 'ParamNames<"/health">',
  keys: "keyof Getters<{ name; age }>",
  wrapped: "IsNever<never>",
  naive: "IsNeverNaive<never>",
};
for (const m of declared.matchAll(/export declare const (\w+): (.*);/g)) console.log(`  ${label[m[1]!]} = ${m[2]}`);

section("[3/3] Where the check stops");
const edge = [
  'declare const config: string; buildPath(config, { anything: 1 });',
  'declare const either: "/a/:x" | "/b/:y"; buildPath(either, { x: 1 });',
  'buildPath("/files/:name.json", { name: "cv" });',
];
const stops = rejected("buildPath", edge);
table(
  ["case", "call", "verdict"],
  [
    ["path typed as string", "any values", verdict(stops, 0)],
    ["path is one of two routes", "names for one of them", verdict(stops, 1)],
    ["dot after a name", 'uses "name"', verdict(stops, 2)],
    ["value is two dots", 'userId: ".."', verdict(rejected("buildPath", [`buildPath("${ROUTE}", { userId: "..", postId: 1 });`]), 0)],
  ],
);
const dots = `/users/${encodeURIComponent("..")}/posts/1`;
let guard = "";
try {
  buildPath(ROUTE, { userId: "..", postId: 1 });
} catch (error) {
  guard = `${(error as Error).constructor.name}: ${(error as Error).message}`;
}
console.log(`  encoded by hand: ${dots}  ->  fetched: ${new URL(dots, "https://app.test").pathname}`);
console.log(`  buildPath at run time: ${guard}`);

const wrong = CALLS.length - 1;
const caught = (set: Set<number>) => [...set].filter((i) => i > 0).length;
result([
  `the loose type rejected ${caught(loose)} of ${wrong} wrong calls; the path type rejected ${caught(typed)} of ${wrong}.`,
  "a path known only at run time is not checked at all.",
]);
