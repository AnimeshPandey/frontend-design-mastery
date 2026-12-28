import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { autoMinimum, naiveLine, resolveLine, type Item } from "./flex-item-sizing.js";

const px = (n: number): string => `${Math.round(n * 10) / 10}`;
const item = (name: string, basis: number, grow: number, shrink: number, min = 0): Item => ({ name, basis, grow, shrink, min });

section("MODEL: one flex line, content box pixels, no padding or borders");

section("[1/4] flex: 1 against flex: auto, three items with 40, 120 and 260 px of content in 600 px");
const contents = [40, 120, 260];
const names = ["icon", "label", "title"];
const one = resolveLine(contents.map((c, i) => item(names[i]!, 0, 1, 1, autoMinimum(c))), 600).sizes;
const auto = resolveLine(contents.map((c, i) => item(names[i]!, c, 1, 1, autoMinimum(c))), 600).sizes;
table(["item", "content", "flex: 1", "flex: auto"], names.map((n, i) => [n, contents[i]!, px(one[i]!), px(auto[i]!)]));

section("[2/4] Shrinking: bases of 400 and 200 px, flex-shrink 1 each, in 300 px");
const pair = [item("wide", 400, 0, 1), item("narrow", 200, 0, 1)];
const real = resolveLine(pair, 300).sizes;
const guess = naiveLine(pair, 300);
table(["item", "basis", "equal split", "browser"], pair.map((p, i) => [p.name, p.basis, px(guess[i]!), px(real[i]!)]));

section("[3/4] A 420 px file name and a 100 px button in 360 px");
const bar = (fileMin: number): Item[] => [item("file name", 420, 0, 1, fileMin), item("button", 100, 0, 1, autoMinimum(100))];
const stuck = resolveLine(bar(autoMinimum(420)), 360);
const fixed = resolveLine(bar(0), 360);
const total = (sizes: number[]): number => sizes.reduce((a, b) => a + b, 0);
table(["min-width of the file name", "file name", "button", "overflow"], [
  ["auto", px(stuck.sizes[0]!), px(stuck.sizes[1]!), px(total(stuck.sizes) - 360)],
  ["0", px(fixed.sizes[0]!), px(fixed.sizes[1]!), px(Math.max(0, total(fixed.sizes) - 360))],
]);
table(["round with min-width: 0", "space to take back", "frozen"], fixed.rounds.map((r, i) => [i + 1, px(-r.freeSpace), r.frozen.join(", ")]));

section("[4/4] 1,000 random rows: how often the equal split is wrong");
const rng = mulberry32(163);
let wrong = 0;
let limited = 0;
for (let n = 0; n < 1000; n++) {
  const row = Array.from({ length: 2 + rng.int(0, 2) }, (_, i) =>
    item(`i${i}`, 40 + rng.int(0, 360), rng.int(0, 2), rng.int(0, 2), rng.next() < 0.4 ? rng.int(0, 200) : 0),
  );
  const width = 100 + rng.int(0, 700);
  const layout = resolveLine(row, width);
  const simple = naiveLine(row, width);
  if (layout.sizes.some((size, i) => Math.abs(size - simple[i]!) > 0.5)) wrong++;
  if (layout.rounds.length > 1) limited++;
}
table(["rows", "equal split wrong", "needed a second round"], [[1000, wrong, limited]]);

result([
  `flex: 1 gives ${one.map(px).join(", ")} px and flex: auto gives ${auto.map(px).join(", ")} px for the same content.`,
  `with min-width: auto the row overflows by ${px(total(stuck.sizes) - 360)} px; with min-width: 0 it fits.`,
  `the equal split gets ${wrong} of 1,000 random rows wrong; ${limited} rows needed more than one round.`,
]);
