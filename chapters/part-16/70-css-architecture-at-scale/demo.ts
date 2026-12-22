import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import {
  PROPERTIES,
  SCALE_STEPS,
  STYLESHEETS,
  createStyler,
  makeApp,
  makeOverrides,
  overrideOutcome,
  stylesheetSize,
  type StyleMode,
} from "./css-architecture-at-scale.js";

const OVERRIDES = 200;
const overrides = makeOverrides(mulberry32(70), OVERRIDES);
const plain = overrideOutcome(overrides, false);
const layered = overrideOutcome(overrides, true);

section(`MODEL: ${OVERRIDES} app overrides of a third-party component library's rules, and a 500-row table whose bar widths change on every render`);
section("[1/3] Overriding library styles, app selectors written naturally (1–2 classes)");
table(["stylesheet structure", "win as written", "need !important or a specificity hack", "win only if app CSS loads last"], [
  ["unlayered library + app CSS", plain.wins, plain.needImportant, plain.orderDependent],
  ["@layer reset, library, components, app", layered.wins, layered.needImportant, layered.orderDependent],
]);

const ROWS = 500;
const RENDERS = 10;
const modes: StyleMode[] = ["runtime CSS-in-JS", "extracted CSS + custom property"];
const rng = mulberry32(7_000);
const frames = Array.from({ length: RENDERS }, () => Array.from({ length: ROWS }, () => rng.int(0, 2_000)));
const runs = modes.map((mode) => {
  const styler = createStyler(mode);
  return { mode, per: frames.map((f) => styler.render(f)) };
});
const shown = [0, 1, 4, 9];
section(`[2/3] ${ROWS} rows, bar width 0–2,000 px from fresh data on each of ${RENDERS} renders`);
table(
  ["render", ...runs.flatMap((r) => [`${r.mode}: rules inserted`, "rules held"]), "custom-property writes"],
  shown.map((i) => [i + 1, ...runs.flatMap((r) => [r.per[i]!.inserted, r.per[i]!.held]), runs[1]!.per[i]!.styleWrites]),
);

const SIZES = [50, 200, 800];
const sheets = STYLESHEETS.map((s) => {
  const app = makeApp(mulberry32(7_070), SIZES.at(-1)!, s.offScale);
  return { how: s.how, at: SIZES.map((n) => stylesheetSize(app.slice(0, n), s)) };
});
const kB = (b: number) => Math.round(b / 100) / 10;
section(`[3/3] CSS shipped as the app grows to ${SIZES.at(-1)} components of 3–8 styled elements, ${PROPERTIES} properties on a ${SCALE_STEPS}-step token scale`);
table(
  ["stylesheet", ...SIZES.map((n) => `rules at ${n} components`), `CSS kB at ${SIZES.at(-1)}`, "class-name bytes per element"],
  sheets.map((r) => [r.how, ...r.at.map((x) => x.rules), kB(r.at.at(-1)!.cssBytes), r.at.at(-1)!.classBytes]),
);

const [rt, ex] = runs;
const [comp, scale, few, many] = sheets.map((r) => r.at.at(-1)!);
const totalInserted = rt!.per.reduce((s, p) => s + p.inserted, 0);
result([
  `${plain.needImportant} of ${OVERRIDES} natural overrides lose to the library without layers and ${plain.orderDependent} more win only if the app's CSS loads last; with @layer, ${layered.needImportant} and ${layered.orderDependent}.`,
  `runtime CSS-in-JS inserts ${rt!.per[0]!.inserted} rules on the first render and ${totalInserted} over ${RENDERS}, holding ${rt!.per.at(-1)!.held}; extracted CSS inserts ${ex!.per.reduce((s, p) => s + p.inserted, 0)} and writes ${ROWS} custom properties a render.`,
  `at ${SIZES.at(-1)} components: component classes ${comp!.rules} rules, ${kB(comp!.cssBytes)} kB; utilities on the token scale ${scale!.rules} rules, ${kB(scale!.cssBytes)} kB, but ${scale!.classBytes} bytes of class names per element against ${comp!.classBytes}; 1 in 20 values off the scale ${few!.rules} rules, 1 in 3 ${many!.rules}.`,
]);
