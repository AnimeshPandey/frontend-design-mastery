import { result, section, table } from "../../../lib/demo-format.js";
import { deepClone, jsonClone, loopClone } from "./deep-clone.js";

class Money {
  constructor(readonly cents: number) {}
  format() {
    return `$${this.cents / 100}`;
  }
}

type Case = [string, () => unknown, (copy: any, source: any) => boolean];

const shared = { n: 1 };
const CASES: Case[] = [
  ["a Date", () => ({ at: new Date(0) }), (c) => c.at instanceof Date],
  ["an undefined property", () => ({ a: undefined }), (c) => "a" in c],
  ["NaN", () => ({ n: NaN }), (c) => Number.isNaN(c.n)],
  ["a Map", () => new Map([["a", 1]]), (c) => c instanceof Map && c.get("a") === 1],
  [
    "an object that holds itself",
    () => {
      const o: any = {};
      o.self = o;
      return o;
    },
    (c) => c.self === c,
  ],
  ["one object in two places", () => ({ a: shared, b: shared }), (c) => c.a === c.b],
  ['a key named "__proto__"', () => JSON.parse('{"__proto__": {"admin": true}}'), (c) => c.admin === undefined],
  ["a class instance", () => new Money(500), (c) => c instanceof Money],
  ["a function", () => ({ run: () => 1 }), (c) => typeof c.run === "function"],
];

const CLONERS: [string, <T>(v: T) => T][] = [
  ["key loop", loopClone],
  ["JSON", jsonClone],
  ["structuredClone", (v) => structuredClone(v)],
  ["deepClone", deepClone],
];

function outcome(clone: <T>(v: T) => T, make: () => unknown, ok: Case[2]): string {
  const source = make();
  try {
    return ok(clone(source), source) ? "kept" : "changed";
  } catch {
    return "throws";
  }
}

section("MODEL: nine values, copied four ways");

section("[1/1] Kept as it was, silently changed, or refused");
const rows = CASES.map(([name, make, ok]) => [name, ...CLONERS.map(([, clone]) => outcome(clone, make, ok))]);
table(["value", ...CLONERS.map(([name]) => name)], rows);

const changed = (column: number) => rows.filter((r) => r[column] === "changed").length;
result([
  `values changed with no error: key loop ${changed(1)}, JSON ${changed(2)}, structuredClone ${changed(3)}, deepClone ${changed(4)}.`,
  `structuredClone is the built in choice; it turns a class instance into a plain object.`,
]);
