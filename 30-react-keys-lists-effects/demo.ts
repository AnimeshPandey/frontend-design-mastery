import { result, section, table } from "../lib/demo-format.js";
import {
  createEffectModel,
  createLeakyEffectModel,
  reconcileList,
} from "./react-keys-lists-effects.js";

const prev = [
  { id: "a", label: "A" },
  { id: "b", label: "B" },
  { id: "c", label: "C" },
];
const next = [
  { id: "c", label: "C" },
  { id: "b", label: "B" },
  { id: "a", label: "A" },
];
const drafts = ["draft-a", "draft-b", "draft-c"];

const bad = reconcileList(prev, next, drafts, "index");
const good = reconcileList(prev, next, drafts, "stable");

const leak = createLeakyEffectModel();
for (let i = 0; i < 5; i++) leak.run([i]);
const clean = createEffectModel();
for (let i = 0; i < 5; i++) clean.run([i]);
clean.unmount();

section("SIMULATION: index keys swap state; effect cleanup vs leak");
section("[1/3] List identity");
table(
  ["mode", "swaps", "rowA state"],
  [
    ["index keys", bad.swaps, bad.stateByRowId.a ?? ""],
    ["stable ids", good.swaps, good.stateByRowId.a ?? ""],
  ],
);
section("[2/3] Effects");
table(
  ["effect", "listeners after 5 runs", "after unmount"],
  [
    ["leaky (no cleanup)", leak.listenerCount(), leak.listenerCount()],
    ["cleanup model", 5, clean.listenerCount()],
  ],
);
section("[3/3] What the numbers mean");
section("  Index keys attach local state to positions; stable ids follow rows.");
result([
  `index swaps ${bad.swaps}; stable swaps ${good.swaps}; leak listeners ${leak.listenerCount()}; clean after unmount ${clean.listenerCount()}.`,
  "Bad keys swap drafts; missing effect cleanup grows listeners.",
]);
