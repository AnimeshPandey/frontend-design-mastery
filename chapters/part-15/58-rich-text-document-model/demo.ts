import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { NORMALIZE_SCOPES, SAVE_EVERY, longDoc, normalizeScope, randomSteps, runInvariants, runSelection } from "./rich-text-document-model.js";

const EDITS = 1_000;
const SEEDS = 1_000;
const STEPS = 100;

const inv = runInvariants(mulberry32(58), EDITS);
let mapped = 0;
let raw = 0;
let shift = 0;
for (let s = 0; s < SEEDS; s++) {
  const r = runSelection(mulberry32(s), STEPS);
  if (r.mapped) mapped++;
  if (r.raw) raw++;
  shift += Math.abs(r.shift);
}

section(`MODEL: blocks of marked text runs (bold, code, italic); random inserts, deletes, mark toggles and block splits`);
section(`[1/3] ${EDITS.toLocaleString("en-US")} random edits, the same steps on both models (texts identical: ${inv.textsMatch ? "yes" : "no"})`);
table(
  ["model", "states breaking an invariant", "runs at the end", "empty runs at the end"],
  [
    ["naive: split runs, never normalize", `${inv.naiveBroken} of ${EDITS}`, inv.naiveRuns, inv.emptyRuns],
    ["normalized after every step", `${inv.tidyBroken} of ${EDITS}`, inv.tidyRuns, 0],
  ],
);
section(`[2/3] A selection on "editor", then ${STEPS} random steps that leave those six letters alone, ${SEEDS.toLocaleString("en-US")} seeds`);
table(
  ["selection kept as", "still covers \"editor\""],
  [
    ["raw offsets", `${raw} of ${SEEDS}`],
    ["positions mapped through every step", `${mapped} of ${SEEDS}`],
  ],
);
section(`  The mapped selection moved ${(shift / SEEDS).toFixed(1)} positions on average.`);
const [short, long] = [20, 200].map((paragraphs) => {
  const start = longDoc(paragraphs);
  const steps = randomSteps(mulberry32(58), start, EDITS);
  return NORMALIZE_SCOPES.map((s) => normalizeScope(start, steps, s));
});
section(`[3/3] Where to normalize: ${EDITS.toLocaleString("en-US")} random edits on documents of 20 and 200 paragraphs`);
table(
  ["normalize", "runs checked per step, 20 paragraphs", "runs checked per step, 200 paragraphs", "invalid states, 200 paragraphs"],
  NORMALIZE_SCOPES.map((s, i) => [s.how, short![i]!.checkedPerStep, long![i]!.checkedPerStep, `${long![i]!.broken} of ${EDITS}`]),
);
result([
  `naive model: ${inv.naiveBroken} of ${EDITS} states break an invariant, ${inv.naiveRuns} runs for text the normalized model holds in ${inv.tidyRuns}.`,
  `normalized model: ${inv.tidyBroken} of ${EDITS}; a mapped selection covers the same text in ${mapped} of ${SEEDS} seeds, raw offsets in ${raw}.`,
  `normalizing only the changed blocks checks ${long![2]!.checkedPerStep} runs per step on 200 paragraphs, the whole document ${long![1]!.checkedPerStep}; normalizing every ${SAVE_EVERY} steps leaves ${long![3]!.broken} of ${EDITS} states invalid.`,
]);
