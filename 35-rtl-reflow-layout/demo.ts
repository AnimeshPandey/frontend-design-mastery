import { result, section, table } from "../lib/demo-format.js";
import { createReflowModel } from "./rtl-reflow-layout.js";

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
section("[3/3] What the numbers mean");
section("  Physical left/right lie in RTL; logical inset/margin mirror correctly.");
result([
  `physical bugs ${audit.physicalBugs}; logical ok ${audit.logicalOk}.`,
  "Prefer logical CSS properties for RTL-safe layout.",
]);
