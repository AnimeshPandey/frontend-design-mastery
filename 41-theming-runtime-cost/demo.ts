import { result, section, table } from "../lib/demo-format.js";
import { createThemingModel } from "./theming-runtime-cost.js";

const model = createThemingModel();
model.setSystem("dark");
model.setUserPref("system");

const fouc = model.bootWithoutBlocker("light");
const blocked = model.bootWithBlocker();
const contrast = model.auditContrast([
  { fg: "#111", bg: "#fff" },
  { fg: "#000", bg: "#000" },
  { fg: "#eee", bg: "#111" },
]);

section("SIMULATION: FOUC without pre-hydration theme vs inline blocker");
section("[1/3] Boot strategies");
table(
  ["strategy", "foucFrames", "applied"],
  [
    [fouc.strategy, fouc.foucFrames, fouc.appliedTheme],
    [blocked.strategy, blocked.foucFrames, blocked.appliedTheme],
  ],
);
section("[2/3] Contrast audit");
section(`  contrast failures: ${contrast}`);
section("[3/3] What the numbers mean");
section("  Inline blocker reads prefers-color-scheme / stored pref before paint.");
result([
  `FOUC frames without blocker ${fouc.foucFrames}; with blocker ${blocked.foucFrames}; contrast fails ${contrast}.`,
  "Pre-hydration theme script → 0 FOUC frames.",
]);
