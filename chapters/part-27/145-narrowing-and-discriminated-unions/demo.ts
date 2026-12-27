import { readFileSync } from "node:fs";
import { join } from "node:path";
import { result, section, table } from "../../../lib/demo-format.js";
import { typecheck } from "../../../lib/typecheck.js";
import {
  isUser,
  isUserByShape,
  looseReduce,
  reduce,
  type LooseRequest,
  type Request,
  type RequestEvent,
} from "./narrowing-and-discriminated-unions.js";

const source = readFileSync(join(import.meta.dirname, "narrowing-and-discriminated-unions.ts"), "utf8");

section("MODEL: one list request, as three fields and as a tagged union");

section("[1/3] States that can be written down, and where a retry ends up");
// The loose type lets every combination of its three fields exist.
const looseStates: LooseRequest[] = [false, true].flatMap((loading) =>
  [undefined, ["a"]].flatMap((data) => [undefined, "503"].map((error) => ({ loading, data, error }))),
);
const meaningless = looseStates.filter((s) => [s.loading, s.data !== undefined, s.error !== undefined].filter(Boolean).length > 1);
table(["model", "writable shapes", "with contradictory fields"], [
  ["three fields", looseStates.length, meaningless.length],
  ["tagged union", 4, 0],
]);
const events: RequestEvent[] = [{ type: "ok", data: ["a"] }, { type: "fail", error: "503" }, { type: "fetch" }];
const looseEnd = events.reduce(looseReduce, { loading: false } as LooseRequest);
const end = events.reduce(reduce, { status: "idle" } as Request);
console.log(`  after ok, fail, retry: three fields = ${JSON.stringify(looseEnd)}`);
console.log(`  after ok, fail, retry: tagged union = ${JSON.stringify(end)}`);

section("[2/3] Add a fifth state and ask the compiler what now needs work");
const errorsIn = (text: string) => typecheck({ "subject.ts": text }).findings.length;
const widenedLoose = source.replace("loading: boolean; data?: string[];", "loading: boolean; refreshing?: boolean; data?: string[];");
const widenedUnion = source.replace('| { status: "idle" }', '| { status: "idle" }\n  | { status: "refreshing"; data: string[] }');
const widenedEvent = source.replace('{ type: "fetch" } |', '{ type: "fetch" } | { type: "cancel" } |');
if ([widenedLoose, widenedUnion, widenedEvent].includes(source)) throw new Error("an edit did not apply");
const added = [
  ["a refreshing flag (three fields)", errorsIn(widenedLoose)],
  ["a refreshing state (tagged union)", errorsIn(widenedUnion)],
  ["a cancel event (tagged union)", errorsIn(widenedEvent)],
] as const;
table(["edit", "places the compiler points at"], added.map(([edit, n]) => [edit, n]));

section("[3/3] Narrowing the compiler does for you, and narrowing it takes on trust");
const probe = [
  'const ids: (number | undefined)[] = [1, undefined, 0];',
  'export const byCheck = ids.filter((id) => id !== undefined);',
  'export const byTruthiness = ids.filter((id) => !!id);',
  'export const byBoolean = ids.filter(Boolean);',
].join("\n");
const declared = typecheck({ "probe.ts": probe }).declarations["probe.ts"]!;
table(
  ["filter", "inferred type"],
  [...declared.matchAll(/export declare const (\w+): (.*);/g)].map((m) => [m[1]!, m[2]!]),
);
const crashes = (guard: (v: unknown) => v is { name: string }): string => {
  const value: unknown = { id: 7 };
  if (!guard(value)) return "rejected";
  try {
    return value.name.toUpperCase();
  } catch {
    return "accepted, then threw";
  }
};
console.log(`  isUserByShape({ id: 7 }): ${crashes(isUserByShape)}`);
console.log(`  isUser({ id: 7 }):        ${crashes(isUser)}`);

result([
  `three fields allow ${looseStates.length} shapes, ${meaningless.length} of them contradictory; the union allows 4 and 0.`,
  `a new state: ${added[1][1]} compile errors with the union, ${added[0][1]} with a flag.`,
]);
