import { result, section, table } from "../../../lib/demo-format.js";
import {
  createEagerGraph,
  createSignalGraph,
  digest,
  memoRender,
  topDownRender,
  type Graph,
  type Tree,
} from "./reactivity-models.js";

const N = 1000;
const tree: Tree = { size: N, branching: 3 };
const LEAF = N - 1;

const top = topDownRender(tree);
const memo = memoRender(tree, LEAF);

const before = Array.from({ length: N }, (_, i) => i);
const after = [...before];
after[LEAF] = -1;
const dirty = digest(before, after);
const chained = [...before];
chained[3] = -1;
const cascade = digest(before, chained, { cascade: new Map([[3, 2], [2, 1], [1, 0]]) });

const g = createSignalGraph();
const cells = before.map((v) => g.signal(v));
const painted: number[] = [];
cells.forEach((cell, i) => g.effect(() => void (painted[i] = cell.get())));
g.resetStats();
cells[LEAF]!.set(-1);
const leaf = g.stats();

function diamond(graph: Graph) {
  const a = graph.signal(1);
  const b = graph.computed(() => a.get() * 2);
  const c = graph.computed(() => a.get() + 1);
  const d = graph.computed(() => b.get() + c.get());
  let glitches = 0;
  graph.effect(() => {
    const seen = d.get();
    if (seen !== a.peek() * 2 + a.peek() + 1) glitches++;
  });
  graph.resetStats();
  a.set(2);
  return { ...graph.stats(), glitches, d: d.get() };
}
const eager = diamond(createEagerGraph());
const pull = diamond(createSignalGraph());

section("MODEL: one value changes in a 1,000-binding dashboard");
section("[1/3] Work to propagate one leaf update");
table(
  ["strategy", "work", "unit"],
  [
    ["top-down render", top.renders, "component renders"],
    ["memoized render", memo.renders + memo.comparisons, `renders ${memo.renders} + prop checks ${memo.comparisons}`],
    ["dirty checking", dirty.evaluations, `watcher evals over ${dirty.passes} passes`],
    ["signal graph", leaf.effectRuns, "effect runs"],
  ],
);
section(`  3 listeners each writing an earlier watcher: ${cascade.evaluations} evals over ${cascade.passes} passes.`);
section("[2/3] Diamond: a → b, a → c, d = b + c, one effect reads d");
table(
  ["graph", "recomputes", "effectRuns", "glitches", "final d"],
  [
    ["eager push", eager.recomputes, eager.effectRuns, eager.glitches, eager.d],
    ["push-dirty / pull", pull.recomputes, pull.effectRuns, pull.glitches, pull.d],
  ],
);
section("[3/3] What the numbers mean");
section("  Re-rendering and re-checking scale with the UI; a dependency graph scales with the change.");
result([
  `one leaf: top-down ${top.renders} renders, dirty checking ${dirty.evaluations} evals, signals ${leaf.effectRuns} effect run.`,
  `diamond: eager ${eager.recomputes} recomputes and ${eager.glitches} glitch; pull ${pull.recomputes} recomputes and ${pull.glitches} glitches.`,
]);
