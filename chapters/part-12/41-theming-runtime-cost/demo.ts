import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { THEME_SWITCHES, createThemingModel, switchRun, themeViews } from "./theming-runtime-cost.js";

const model = createThemingModel();
model.setSystem("dark");
model.setUserPref("system");

const fouc = model.bootWithoutBlocker("light");
const blocked = model.bootWithBlocker();
const pairs = [
  { fg: "#111", bg: "#fff" },
  { fg: "#000", bg: "#000" },
  { fg: "#eee", bg: "#111" },
  { fg: "#aaa", bg: "#fff" },
];
const contrast = model.auditContrast(pairs);

section("SIMULATION: FOUC without pre-hydration theme vs inline blocker");
section("[1/3] Boot strategies");
table(
  ["strategy", "foucFrames", "applied"],
  [
    [fouc.strategy, fouc.foucFrames, fouc.appliedTheme],
    [blocked.strategy, blocked.foucFrames, blocked.appliedTheme],
  ],
);
section("[2/3] Contrast audit against WCAG's 4.5:1 for normal text");
section(`  contrast failures: ${contrast} of ${pairs.length} pairs`);
const views = themeViews(mulberry32(41), 10_000);
section(`[3/3] Switching theme on ${views.length.toLocaleString("en-US")} page views (1,000 to 6,000 elements, devices 1x to 4x slower): main-thread cost`);
const switches = THEME_SWITCHES.map((x) => ({ how: x.how, ...switchRun(views, x) }));
table(
  ["theme switch", "main-thread ms (mean)", "longest frame p75 ms", "frames over 16.7 ms (mean)", "fade smooth on"],
  switches.map((r) => [r.how, String(r.mainMs), String(r.longestP75), String(r.overBudget), r.smoothPct === null ? "no fade" : `${r.smoothPct}% of views`]),
);
result([
  `FOUC frames without blocker ${fouc.foucFrames}; with blocker ${blocked.foucFrames}; contrast fails ${contrast}.`,
  "Pre-hydration theme script → 0 FOUC frames.",
  `theme switch: flip ${switches[0]!.mainMs} ms; color transitions ${switches[1]!.mainMs} ms, smooth on ${switches[1]!.smoothPct}% of views; View Transition ${switches[2]!.mainMs} ms, smooth on ${switches[2]!.smoothPct}%.`,
]);
