import { result, section, table } from "../lib/demo-format.js";
import { createTokenPerfModel } from "./design-tokens-perf.js";

const model = createTokenPerfModel({
  "--color-bg": "#fff",
  "--color-fg": "#111",
  "--space-1": "4px",
});
const next = {
  "--color-bg": "#111",
  "--color-fg": "#eee",
  "--space-1": "4px",
};
const N = 500;
const css = model.switchCssVars(N, next);
const inline = model.switchInline(N, next);

section("SIMULATION: 500 components — CSS vars vs inline theme switch");
section("[1/3] Layout / style writes");
table(
  ["strategy", "layoutCount", "styleWrites"],
  [
    [css.strategy, css.layoutCount, css.styleWrites],
    [inline.strategy, inline.layoutCount, inline.styleWrites],
  ],
);
section("[2/3] What changed");
section("  CSS variables: one cascade pass on the root.");
section("  Inline styles: write every token on every component → N layouts.");
section("[3/3] What the numbers mean");
section("  Prefer token CSS variables for runtime theme switches.");
result([
  `css-vars layouts ${css.layoutCount}; inline layouts ${inline.layoutCount} (${N} components).`,
  "Theme switch cost: CSS vars ≪ per-node inline styles.",
]);
