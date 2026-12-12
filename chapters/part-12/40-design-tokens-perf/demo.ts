import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { TOKEN_UPDATES, createTokenPerfModel, dashboard, tokenRun } from "./design-tokens-perf.js";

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
const widgets = dashboard(mulberry32(40), 12);
section(`[3/3] Changing one token for one widget on a dashboard of ${widgets.length} widgets and ${widgets.reduce((x, y) => x + y, 0)} elements, mean over widgets`);
const updates = TOKEN_UPDATES.map((u) => ({ how: u.how, ...tokenRun(widgets, u) }));
table(
  ["where the token changes", "style writes", "elements restyled", "elements laid out", "model ms"],
  updates.map((r) => [r.how, String(r.writes), String(r.restyled), String(r.laidOut), String(r.ms)]),
);
result([
  `css-vars layouts ${css.layoutCount}; inline layouts ${inline.layoutCount} (${N} components).`,
  "Theme switch cost: CSS vars ≪ per-node inline styles.",
  `one widget's accent: on :root ${updates[1]!.ms} ms, on the widget ${updates[2]!.ms} ms; its gap ${updates[3]!.ms} ms, or ${updates[4]!.ms} ms with contain: strict.`,
]);
