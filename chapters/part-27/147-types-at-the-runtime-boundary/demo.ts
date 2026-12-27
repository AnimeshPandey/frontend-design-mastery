import { readFileSync } from "node:fs";
import { join } from "node:path";
import { result, section, table } from "../../../lib/demo-format.js";
import { typecheck } from "../../../lib/typecheck.js";
import { readWithCast, readWithSchema, summary } from "./types-at-the-runtime-boundary.js";

const source = readFileSync(join(import.meta.dirname, "types-at-the-runtime-boundary.ts"), "utf8");

const good = { id: "o1", total: 30, items: [{ sku: "a", qty: 1 }, { sku: "b", qty: 2 }] };
const PAYLOADS: [name: string, body: unknown][] = [
  ["correct", good],
  ["qty sent as text", { ...good, items: [{ sku: "a", qty: "1" }, { sku: "b", qty: 2 }] }],
  ["total sent as text", { ...good, total: "30" }],
  ["total is null", { ...good, total: null }],
  ["items missing", { id: "o1", total: 30 }],
  ["id sent as a number", { ...good, id: 7 }],
  ["error body with status 200", { error: "rate limited" }],
];

type Outcome = { kind: "right" | "wrong output" | "throws later" | "rejected"; detail: string };

function run(read: (json: string) => ReturnType<typeof readWithCast>, body: unknown, expected: string): Outcome {
  let order;
  try {
    order = read(JSON.stringify(body));
  } catch (error) {
    return { kind: "rejected", detail: (error as Error).message };
  }
  try {
    const text = summary(order);
    return { kind: text === expected ? "right" : "wrong output", detail: text };
  } catch (error) {
    return { kind: "throws later", detail: (error as Error).constructor.name };
  }
}

section("MODEL: one order endpoint, read two ways, then rendered");

section("[1/3] What reaches the screen");
const expected = summary(readWithSchema(JSON.stringify(good)));
const outcomes = PAYLOADS.map(([name, body]) => ({
  name,
  cast: run(readWithCast, body, expected),
  schema: run(readWithSchema, body, expected),
}));
table(
  ["payload", "as Order", "schema"],
  outcomes.map((o) => [o.name, `${o.cast.kind}: ${o.cast.detail}`, o.schema.kind]),
);

section("[2/3] Where the schema stops each bad payload");
for (const o of outcomes) if (o.schema.kind === "rejected") console.log(`  ${o.schema.detail}`);

section("[3/3] What the compiler knows");
const probe = [
  'import { Order, type Schema } from "./subject.js";',
  'export const parsed = JSON.parse("{}");',
  "export const checked = Order.parse(null);",
].join("\n");
const declared = typecheck({ "subject.ts": source, "use.ts": probe }).declarations["use.ts"]!;
for (const m of declared.matchAll(/export declare const (\w+): ([\s\S]*?);\n(?=export|$)/g)) {
  console.log(`  ${m[1]}: ${m[2]!.replace(/\s+/g, " ")}`);
}
const unchecked = typecheck({ "a.ts": 'export const n: number = JSON.parse("\\"x\\"");\n' }).findings.length;
console.log(`  assigning JSON.parse(...) to a number: ${unchecked} errors`);

const bad = outcomes.slice(1);
const silent = bad.filter((o) => o.cast.kind === "wrong output" || o.cast.kind === "right").length;
const later = bad.filter((o) => o.cast.kind === "throws later").length;
const rejected = bad.filter((o) => o.schema.kind === "rejected").length;
result([
  `with \`as Order\`, all ${bad.length} bad payloads got in: ${later} threw later and ${silent} rendered without any error.`,
  `the schema rejected ${rejected} of ${bad.length} at the boundary, naming the field.`,
]);
