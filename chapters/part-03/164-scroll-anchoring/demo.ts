import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { Offsets, prepend, scrollUp, type Strategy } from "./scroll-anchor.js";

const rng = mulberry32(164);
const real = Array.from({ length: 1000 }, () => 40 + rng.int(0, 160));
const estimate = 60;
const options = { estimate, viewport: 600, overscan: 3, step: 300, steps: 40 };
const strategies: Strategy[] = ["keep the pixel", "keep the row"];

section("MODEL: 1,000 chat messages from 40 to 200 px tall, each guessed at 60 px until rendered");

section("[1/4] The scrollbar before anything is measured");
const guessed = estimate * real.length;
const actual = real.reduce((sum, h) => sum + h, 0);
table(["list height", "px"], [["guessed", guessed], ["real", actual], ["short by", actual - guessed]]);

section("[2/4] Scrolling up from the newest message, 300 px at a time, 40 times");
const runs = strategies.map((strategy) => ({ strategy, ...scrollUp(real, strategy, options) }));
table(["on measuring", "jumps", "text moved by itself, px", "worst jump, px"], runs.map((r) => [r.strategy, r.jumps, r.moved, r.worst]));

section("[3/4] 20 older messages arrive while m5 is at the top");
const keys = real.slice(0, 100).map((_, i) => `m${i}`);
const older = Array.from({ length: 20 }, (_, i) => `old${i}`);
const tops = strategies.map((strategy) => prepend(keys, older, 5 * estimate, estimate, strategy));
table(["on prepend", "message at the top afterwards"], strategies.map((s, i) => [s, tops[i]!]));

section("[4/4] Cost of 1,000 height changes in a list of 100,000 rows");
const rows = 100_000;
const offsets = new Offsets(Array.from({ length: rows }, () => estimate));
let rewrite = 0;
const pick = mulberry32(1640);
for (let n = 0; n < 1000; n++) {
  const index = pick.int(0, rows - 1);
  offsets.set(index, estimate + 1 + pick.int(0, 100));
  rewrite += rows - index;
}
table(["structure", "cells written"], [["prefix sum array", rewrite], ["binary indexed tree", offsets.writes]]);

const [pixel, row] = runs;
result([
  `keeping the pixel moved the text ${pixel!.jumps} times, ${pixel!.moved} px in all; keeping the row moved it ${row!.moved} px.`,
  `after a prepend the pixel strategy shows ${tops[0]} and the row strategy still shows ${tops[1]}.`,
  `1,000 height changes wrote ${offsets.writes} tree cells against ${rewrite} array cells.`,
]);
