import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { BAR_PX, EXPANSIONS, TOOLBAR_LAYOUTS, createReflowModel, toolbarIssues, toolbars } from "./rtl-reflow-layout.js";

const model = createReflowModel("ltr");
const boxes = [
  { id: "a", left: 16 },
  { id: "b", marginLeft: 8 },
  { id: "c", insetInlineStart: 16 },
  { id: "d", marginInlineStart: 8 },
  { id: "e", left: 0, insetInlineStart: 0 },
];

const audit = model.audit(boxes);
model.setDir("ltr");
const ltr = model.layout(boxes[0]!, 1000);
model.setDir("rtl");
const rtlPhysical = model.layout(boxes[0]!, 1000);
const rtlLogical = model.layout(boxes[2]!, 1000);

section("SIMULATION: LTR→RTL — physical bugs vs logical props");
section("[1/3] Audit under RTL");
table(
  ["metric", "value"],
  [
    ["physical bugs", audit.physicalBugs],
    ["logical ok", audit.logicalOk],
    ["reflow cost (5 boxes, rtl)", model.reflowCost(5)],
  ],
);
section("[2/3] Mirror sample");
table(
  ["box", "dir", "inlineStart", "bug"],
  [
    ["physical left:16", "ltr", ltr.inlineStart, String(ltr.bug)],
    ["physical left:16", "rtl", rtlPhysical.inlineStart, String(rtlPhysical.bug)],
    ["logical start:16", "rtl", rtlLogical.inlineStart, String(rtlLogical.bug)],
  ],
);
const bars = toolbars(mulberry32(35), 300);
const labels = bars.reduce((n, b) => n + b.lens.length, 0);
section(`[3/3] ${bars.length} toolbars, ${labels} labels, in a ${BAR_PX} px bar: what translation does to three layouts`);
const issues = TOOLBAR_LAYOUTS.map((l, i) => ({ ...l, n: EXPANSIONS.map((e) => toolbarIssues(bars, i, e.factor)) }));
table(
  ["layout", "what goes wrong", ...EXPANSIONS.map((e) => e.name)],
  issues.map((r) => [r.how, r.cost, ...r.n.map(String)]),
);
result([
  `physical bugs ${audit.physicalBugs}; logical ok ${audit.logicalOk}.`,
  "Prefer logical CSS properties for RTL-safe layout.",
  `${labels} labels 60% longer: fixed buttons cut ${issues[0]!.n[2]}; wrapping grew ${issues[1]!.n[2]} of ${bars.length} toolbars; an overflow menu hid ${issues[2]!.n[2]} buttons (English: ${issues[0]!.n[0]}, ${issues[1]!.n[0]}, ${issues[2]!.n[0]}).`,
]);
