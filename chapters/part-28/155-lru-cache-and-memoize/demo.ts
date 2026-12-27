import { result, section, table } from "../../../lib/demo-format.js";
import { createLru, jsonKey, memoize, stableKey } from "./lru-cache-and-memoize.js";

section("MODEL: a search box that revisits pages, and a memoised function");

section("[1/2] Twelve page views, room for three");
const VIEWS = ["home", "list", "home", "item1", "home", "item2", "home", "item3", "home", "list", "home", "item1"];

/** Count the views that needed no request. */
function hits(refreshOnRead: boolean): number {
  const lru = createLru<string, true>(3);
  const fifo: string[] = [];
  let count = 0;
  for (const page of VIEWS) {
    if (refreshOnRead) {
      if (lru.get(page)) count++;
      else lru.set(page, true);
    } else if (fifo.includes(page)) count++;
    else if (fifo.push(page) > 3) fifo.shift();
  }
  return count;
}
const oldest = hits(false);
const recent = hits(true);
table(
  ["what gets dropped", "views served from the cache"],
  [
    ["the oldest insert", `${oldest} of ${VIEWS.length}`],
    ["the least recently used", `${recent} of ${VIEWS.length}`],
  ],
);

section("[2/2] Two different calls: which key can tell them apart?");
const PAIRS: [string, unknown, unknown][] = [
  ["undefined / null", undefined, null],
  ["NaN / null", NaN, null],
  ["-0 / 0", -0, 0],
  ["{a: undefined} / {}", { a: undefined }, {}],
  ["two different Maps", new Map([["a", 1]]), new Map([["b", 2]])],
];
const attempt = (key: (args: unknown[]) => string, a: unknown, b: unknown) => {
  try {
    return key([a]) === key([b]) ? "same key: wrong answer" : "two keys";
  } catch {
    return "refuses";
  }
};
const rows = PAIRS.map(([name, a, b]) => [name, attempt(jsonKey, a, b), attempt(stableKey, a, b)]);
table(["arguments", "JSON.stringify", "stableKey"], rows);

const describeSize = memoize((map: Map<string, number>) => [...map.keys()].join(), { key: jsonKey });
const first = describeSize(new Map([["a", 1]]));
const second = describeSize(new Map([["b", 2]]));
console.log(`with JSON keys, the second Map was answered "${second}", the keys of the first ("${first}")`);

result([
  `with room for 3, keeping what was used recently served ${recent} views against ${oldest}.`,
  `JSON keys confused ${rows.filter((r) => r[1]!.startsWith("same")).length} of ${rows.length} pairs; stableKey confused ${rows.filter((r) => r[2]!.startsWith("same")).length}.`,
]);
