import { result, section, table } from "../../../lib/demo-format.js";
import { STATE_HOMES, createReconciler, h, keystrokeCost } from "./react-reconciliation-model.js";

const rec = createReconciler();
const child = (n: number) => h("Child", { n }, []);
const tree1 = h("App", { v: 1 }, [child(1), child(2), child(3)]);
const first = rec.render(tree1);
const same = rec.render(h("App", { v: 1 }, [child(1), child(2), child(3)]));
const changed = rec.render(h("App", { v: 2 }, [child(1), child(2), child(3)]));

section("SIMULATION: VDOM reconciler — same props bailout vs prop change");
section("[1/3] Diff counters");
table(
  ["render", "childWork", "bailouts", "commits"],
  [
    ["initial", first.childWork, first.bailouts, first.commits],
    ["same props", same.childWork, same.bailouts, same.commits],
    ["prop change", changed.childWork, changed.bailouts, changed.commits],
  ],
);
section("[2/3] What changed");
section("  Identical props bail out — zero child work on the second pass.");
section("  A prop change commits and walks children again.");
section("[3/3] One keystroke in a 275-component page: where the form state lives");
const homes = STATE_HOMES.map((x) => ({ how: x.how, ...keystrokeCost(x) }));
table(
  ["form state", "components rendered", "memo or selector checks", "ms per keystroke"],
  homes.map((r) => [r.how, String(r.renders), String(r.compares), String(r.ms)]),
);
result([
  `same props → ${same.childWork} child work; prop change → ${changed.childWork} child work.`,
  "VDOM model: same props ⇒ 0 child work.",
  `one keystroke: App state rendered ${homes[0]!.renders} components in ${homes[0]!.ms} ms; memo ${homes[1]!.renders} after ${homes[1]!.compares} checks; a shared context ${homes[2]!.renders}; a store with selectors ${homes[3]!.renders} after ${homes[3]!.compares} selector runs; local state ${homes[4]!.renders}.`,
]);
