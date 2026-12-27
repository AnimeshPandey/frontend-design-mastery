import { isDeepStrictEqual } from "node:util";
import { result, section, table } from "../../../lib/demo-format.js";
import { deepEqual, jsonEqual, loopEqual } from "./deep-equality.js";

class Point {
  x = 1;
}

/** Name, first value, second value, and whether a form or a test should call them equal. */
const PAIRS: [string, unknown, unknown, boolean][] = [
  ["same keys, other order", { a: 1, b: 2 }, { b: 2, a: 1 }, true],
  ["second has an extra key", { a: 1 }, { a: 1, b: 2 }, false],
  ["NaN and NaN", { n: NaN }, { n: NaN }, true],
  ["NaN and null", { n: NaN }, { n: null }, false],
  ["undefined key and no key", { a: undefined }, {}, false],
  ["a Date and its text", { at: new Date(0) }, { at: "1970-01-01T00:00:00.000Z" }, false],
  ["Maps with other content", new Map([["a", 1]]), new Map([["b", 2]]), false],
  ["a hole and undefined", [1, , 3], [1, undefined, 3], false],
  ["a class instance and a plain object", new Point(), { x: 1 }, false],
];
const CHECKS: [string, (a: unknown, b: unknown) => boolean][] = [
  ["JSON text", jsonEqual],
  ["key loop", loopEqual],
  ["node:util", isDeepStrictEqual],
  ["deepEqual", deepEqual],
];

section("MODEL: nine pairs, compared four ways");

section("[1/1] Does it say equal?");
const word = (v: boolean) => (v ? "equal" : "differ");
const rows = PAIRS.map(([name, a, b, want]) => [name, word(want), ...CHECKS.map(([, check]) => word(check(a, b)))]);
table(["pair", "expected", ...CHECKS.map(([name]) => name)], rows);

const wrong = (column: number) => rows.filter((r) => r[column] !== r[1]).length;
result([
  `wrong answers out of ${rows.length}: JSON text ${wrong(2)}, key loop ${wrong(3)}, node:util ${wrong(4)}, deepEqual ${wrong(5)}.`,
  `"equal" is a choice: the expected column is the one a form's unsaved changes check needs.`,
]);
