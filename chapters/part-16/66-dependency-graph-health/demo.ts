import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { blastRadius, clone, erode, instability, LAYERS, makeCodebase, modulesInCycles, violations, type Check, type Graph } from "./dependency-graph-health.js";

const WEEKS = 52;
const PER_WEEK = 6;
const SHORTCUTS = 0.15;
const base = makeCodebase(mulberry32(66));
const N = base.modules.length;

const measure = (g: Graph) => {
  const br = blastRadius(g);
  const feat = base.modules.filter((m) => m.rank === 3).map((m) => br[m.id]!);
  return {
    edges: g.imports.reduce((s, o) => s + o.length, 0),
    violations: violations(g),
    cycles: modulesInCycles(g),
    mean: br.reduce((s, x) => s + x, 0) / N,
    max: Math.max(...br),
    feature: feat.reduce((s, x) => s + x, 0) / feat.length,
    inst: instability(g),
  };
};

const runs: Array<{ label: string; check: Check }> = [
  { label: `week ${WEEKS}, no check`, check: "none" },
  { label: `week ${WEEKS}, layer rule in CI`, check: "layers" },
  { label: `week ${WEEKS}, layer rule + no new cycles`, check: "layers+cycles" },
];
const start = { label: "week 0", m: measure(base), rejected: 0 };
const after = runs.map((r) => {
  const g = clone(base);
  const rejected = erode(g, mulberry32(6_600), WEEKS, PER_WEEK, SHORTCUTS, r.check);
  return { label: r.label, m: measure(g), rejected };
});
const rows = [start, ...after];

section(`MODEL: ${N} modules in 5 layers (shared, data, ui, 8 features of 5 modules, app); ${PER_WEEK} new imports a week, ${SHORTCUTS * 100}% of them shortcuts`);
section("[1/3] Graph health after a year");
table(
  ["state", "imports", "layer violations", "modules in cycles", "mean blast radius", "max blast radius", "rejected by CI"],
  rows.map((r) => [r.label, r.m.edges, r.m.violations, r.m.cycles, r.m.mean.toFixed(1), r.m.max, r.rejected]),
);

section("[2/3] What one change to a feature module can break: modules that depend on it, directly or not");
table(
  ["state", "mean over the 40 feature modules"],
  rows.map((r) => [r.label, r.m.feature.toFixed(1)]),
);

const byLayer = (inst: number[]) =>
  LAYERS.map((_, rank) => {
    const xs = base.modules.filter((m) => m.rank === rank).map((m) => inst[m.id]!);
    return (xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(2);
  });
section("[3/3] Mean instability per layer, I = outgoing / (incoming + outgoing): 0 is depended on, 1 only depends");
table(
  ["state", ...LAYERS],
  [rows[0]!, rows[1]!, rows[3]!].map((r) => [r.label, ...byLayer(r.m.inst)]),
);

const [w0, none, layers, full] = rows;
result([
  `after ${WEEKS} weeks with no check: ${none!.m.violations} layer violations and ${none!.m.cycles} of ${N} modules in cycles; a layer rule plus a cycle check in CI keeps both at ${full!.m.violations} and ${full!.m.cycles}.`,
  `the layer rule alone still lets ${layers!.m.cycles} modules fall into cycles; mean blast radius goes ${w0!.m.mean.toFixed(1)} → ${none!.m.mean.toFixed(1)} modules unchecked, ${full!.m.mean.toFixed(1)} checked.`,
  `a change to a feature module reaches ${none!.m.feature.toFixed(1)} modules on average unchecked against ${full!.m.feature.toFixed(1)} checked; CI rejected ${full!.rejected} of ${WEEKS * PER_WEEK} new imports.`,
]);
