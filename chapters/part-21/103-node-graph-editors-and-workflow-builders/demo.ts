import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, FIT, LAYERS, LAYOUTS, PER_LAYER, RENDERERS, SCREEN_H, SCREEN_W, COL_W, ROW_H, caughtWhenConnecting, cycleCheck, editing, frame, grow, mistakes, visibleNodes, workflow } from "./node-graph-editors-and-workflow-builders.js";

const g = workflow(mulberry32(103));
section(`MODEL: a workflow of ${g.nodes.length.toLocaleString("en-US")} nodes and ${g.edges.length.toLocaleString("en-US")} edges in ${LAYERS} columns, on a ${SCREEN_W}x${SCREEN_H} screen`);

section("[1/3] Rendering: 50 views at 100% zoom and the whole graph zoomed to fit, dragging a visible node");
const rng = mulberry32(1030);
const views = Array.from({ length: 50 }, () => {
  const v = { x: Math.floor(rng.next() * (LAYERS * COL_W - SCREEN_W)), y: Math.floor(rng.next() * (PER_LAYER * ROW_H - SCREEN_H)), zoom: 1 };
  const vis = [...visibleNodes(g, v)];
  return { v, dragged: vis[Math.floor(rng.next() * vis.length)]! };
});
const rows = RENDERERS.map((how) => {
  const near = views.map(({ v, dragged }) => frame(g, how, v, dragged));
  const avg = (f: (r: (typeof near)[number]) => number) => near.reduce((a, r) => a + f(r), 0) / near.length;
  const far = frame(g, how, FIT, views[0]!.dragged);
  return { how, mounted: avg((r) => r.mounted), first: avg((r) => r.firstMs), drag: avg((r) => r.dragMs), farFirst: far.firstMs, farDrag: far.dragMs };
});
table(
  ["renderer", "elements mounted at 100%", "first render at 100%", "drag frame at 100%", "zooming out to fit", "drag frame when fitted"],
  rows.map((r) => [r.how, r.mounted.toFixed(0), `${r.first.toFixed(1)} ms`, `${r.drag.toFixed(2)} ms`, `${r.farFirst.toFixed(1)} ms`, `${r.farDrag.toFixed(1)} ms`]),
);

section("[2/3] Validating connections: 10,000 connections, 30% of ports typed any, sample data upstream for 80%");
const ms = mistakes(mulberry32(1031), 10_000);
const checks = CHECKS.map((how) => ({ how, caught: ms.filter((m) => caughtWhenConnecting(m, how)).length }));
table(["check", "mistakes caught when connecting", "mistakes that reached a run"], checks.map((c) => [c.how, c.caught, ms.length - c.caught]));
const cr = mulberry32(1032);
const tries = Array.from({ length: 400 }, () => {
  const from = Math.floor(cr.next() * g.nodes.length);
  const back = cr.next() < 0.1;
  const fl = g.nodes[from]!.layer;
  const tl = back ? Math.floor(cr.next() * (fl + 1)) : Math.min(LAYERS - 1, fl + 1 + Math.floor(cr.next() * 3));
  const to = tl * PER_LAYER + Math.floor(cr.next() * PER_LAYER);
  return { plain: cycleCheck(g, from, to, false), pruned: cycleCheck(g, from, to, true) };
});
const avgVisit = (k: "plain" | "pruned") => tries.reduce((a, t) => a + t[k].visited, 0) / tries.length;
table(
  ["cycle check before connecting", "nodes visited, average", "connections refused as cycles"],
  [["search everything downstream of the target", avgVisit("plain").toFixed(0), tries.filter((t) => t.plain.cycle).length], ["stop at the source's column", avgVisit("pruned").toFixed(0), tries.filter((t) => t.pruned.cycle).length]],
);

section("[3/3] Layout while building: 50 people each add 80 nodes, one at a time");
const sessions = Array.from({ length: 50 }, (_, i) => grow(mulberry32(1100 + i), 81));
const lay = LAYOUTS.map((how) => {
  const rs = sessions.map((s) => editing(s, how));
  const avg = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  return { how, moved: avg((r) => r.editsThatMoved), perEdit: avg((r) => r.movedPerEdit), crossings: avg((r) => r.crossings), height: avg((r) => r.height), tidy: avg((r) => r.tidyMove) };
});
table(
  ["layout", "edits that moved other nodes", "other nodes moved per edit", "edge crossings at the end", "height at the end", "nodes moved by the final tidy-up"],
  lay.map((l) => [l.how, `${l.moved.toFixed(1)} of 80`, l.perEdit.toFixed(1), l.crossings.toFixed(1), `${l.height.toFixed(0)} px`, l.tidy.toFixed(1)]),
);

result([
  `re-rendering every node and edge cost ${rows[0]!.drag.toFixed(1)} ms per drag frame; memoized nodes ${rows[1]!.drag.toFixed(2)} ms; mounting only visible elements ${rows[2]!.drag.toFixed(2)} ms, but zooming out to fit still took ${rows[2]!.farFirst.toFixed(1)} ms, or ${rows[3]!.farFirst.toFixed(1)} ms with simple shapes`,
  `type checks when connecting caught ${checks[1]!.caught} of ${ms.length} mistakes; adding cycle checks ${checks[2]!.caught}, and typing any ports from sample data ${checks[3]!.caught}; a cycle check visited ${avgVisit("plain").toFixed(0)} nodes, or ${avgVisit("pruned").toFixed(0)} when it stopped at the source's column`,
  `auto-layout after every change moved other nodes in ${lay[0]!.moved.toFixed(1)} of 80 edits; placing only new nodes moved none but ended ${lay[1]!.height.toFixed(0)} px tall with ${lay[1]!.crossings.toFixed(1)} crossings, against ${lay[0]!.height.toFixed(0)} px and ${lay[0]!.crossings.toFixed(1)}; a tidy-up on request moved ${lay[2]!.tidy.toFixed(1)} nodes once`,
]);
