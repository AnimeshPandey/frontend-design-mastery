import type { Rng } from "../../../lib/rng.js";

export type GNode = { id: number; layer: number; x: number; y: number };
export type Edge = { from: number; to: number };
export type Graph = { nodes: GNode[]; edges: Edge[] };

export const LAYERS = 40;
export const PER_LAYER = 50;
export const COL_W = 300;
export const ROW_H = 120;
export const NODE_W = 200;
export const NODE_H = 80;

export function workflow(rng: Rng): Graph {
  const nodes: GNode[] = [];
  const edges: Edge[] = [];
  for (let l = 0; l < LAYERS; l++)
    for (let i = 0; i < PER_LAYER; i++) {
      const id = nodes.length;
      nodes.push({ id, layer: l, x: l * COL_W, y: i * ROW_H });
      if (l === 0) continue;
      const froms = new Set<number>();
      const k = rng.next() < 0.3 ? 2 : 1;
      while (froms.size < k) froms.add((l - 1) * PER_LAYER + Math.min(PER_LAYER - 1, Math.max(0, i + Math.floor(rng.next() * 7) - 3)));
      for (const from of froms) edges.push({ from, to: id });
    }
  return { nodes, edges };
}

export type View = { x: number; y: number; zoom: number };
export const SCREEN_W = 1440;
export const SCREEN_H = 900;
export const FIT: View = { x: 0, y: 0, zoom: Math.min(SCREEN_W / (LAYERS * COL_W), SCREEN_H / (PER_LAYER * ROW_H)) };

export const visibleNodes = (g: Graph, v: View) =>
  new Set(g.nodes.filter((n) => n.x + NODE_W >= v.x && n.x <= v.x + SCREEN_W / v.zoom && n.y + NODE_H >= v.y && n.y <= v.y + SCREEN_H / v.zoom).map((n) => n.id));

export const NODE_US = 40;
export const EDGE_US = 15;
export const MEMO_US = 1;
export const LOD_NODE_US = 4;
export const LOD_EDGE_US = 3;
export const LOD_BELOW = 0.5;

export const RENDERERS = ["re-render every node and edge", "memoized nodes and edges", "memoized, only visible elements mounted", "the same, simple shapes when zoomed out"] as const;
export type Renderer = (typeof RENDERERS)[number];

export function frame(g: Graph, how: Renderer, v: View, dragged: number): { mounted: number; firstMs: number; dragMs: number } {
  const culled = how === RENDERERS[2] || how === RENDERERS[3];
  const vis = visibleNodes(g, v);
  const nodes = culled ? vis.size : g.nodes.length;
  const edges = culled ? g.edges.filter((e) => vis.has(e.from) || vis.has(e.to)).length : g.edges.length;
  const simple = how === RENDERERS[3] && v.zoom < LOD_BELOW;
  const [nodeUs, edgeUs] = simple ? [LOD_NODE_US, LOD_EDGE_US] : [NODE_US, EDGE_US];
  const firstMs = (nodes * nodeUs + edges * edgeUs) / 1000;
  const deg = g.edges.filter((e) => e.from === dragged || e.to === dragged).length;
  const dragMs = how === RENDERERS[0] ? firstMs : ((nodes + edges) * MEMO_US + nodeUs + deg * edgeUs) / 1000;
  return { mounted: nodes + edges, firstMs, dragMs };
}

export const ANY_SHARE = 0.3;
export const SAMPLE_SHARE = 0.8;
export type Mistake = { kind: "type" | "cycle"; anyPort: boolean; sample: boolean };

export function mistakes(rng: Rng, connections: number): Mistake[] {
  const out: Mistake[] = [];
  for (let i = 0; i < connections; i++) {
    const r = rng.next();
    const anyPort = rng.next() < ANY_SHARE;
    const sample = rng.next() < SAMPLE_SHARE;
    if (r < 0.12) out.push({ kind: "type", anyPort, sample });
    else if (r < 0.15) out.push({ kind: "cycle", anyPort, sample });
  }
  return out;
}

export const CHECKS = ["no checks until it runs", "declared port types when connecting", "port types and cycles when connecting", "the same, typing any ports from sample data"] as const;
export type Check = (typeof CHECKS)[number];

export function caughtWhenConnecting(m: Mistake, how: Check): boolean {
  if (how === CHECKS[0]) return false;
  if (m.kind === "cycle") return how !== CHECKS[1];
  return !m.anyPort || (how === CHECKS[3] && m.sample);
}

export function cycleCheck(g: Graph, from: number, to: number, pruneByLayer: boolean): { cycle: boolean; visited: number } {
  const down = new Map<number, number[]>();
  for (const e of g.edges) down.set(e.from, [...(down.get(e.from) ?? []), e.to]);
  const limit = g.nodes[from]!.layer;
  const seen = new Set([to]);
  const stack = [to];
  while (stack.length) {
    const n = stack.pop()!;
    if (n === from) return { cycle: true, visited: seen.size };
    for (const d of down.get(n) ?? []) if (!seen.has(d) && (!pruneByLayer || g.nodes[d]!.layer <= limit)) {
      seen.add(d);
      stack.push(d);
    }
  }
  return { cycle: false, visited: seen.size };
}

export type Pos = { x: number; y: number };

export function grow(rng: Rng, n: number): number[][] {
  const parents: number[][] = [[]];
  for (let i = 1; i < n; i++) {
    const p = i - 1 - Math.floor(rng.next() * Math.min(i, 8));
    const ps = [p];
    const q = Math.floor(rng.next() * i);
    if (i > 3 && rng.next() < 0.2 && q !== p) ps.push(q);
    parents.push(ps);
  }
  return parents;
}

export function layered(parents: number[][]): Pos[] {
  const layer: number[] = [];
  parents.forEach((ps, i) => (layer[i] = ps.length ? 1 + Math.max(...ps.map((p) => layer[p]!)) : 0));
  const kids: number[][] = parents.map(() => []);
  parents.forEach((ps, c) => ps.forEach((p) => kids[p]!.push(c)));
  const rows: number[][] = [];
  parents.forEach((_, i) => (rows[layer[i]!] ??= []).push(i));
  const y: number[] = [];
  const place = (row: number[]) => row.forEach((i, k) => (y[i] = (k - (row.length - 1) / 2) * ROW_H));
  const median = (ns: number[], fallback: number) => {
    const at = ns.map((n) => y[n]!).sort((a, b) => a - b);
    const h = at.length >> 1;
    return at.length === 0 ? fallback : at.length % 2 ? at[h]! : (at[h - 1]! + at[h]!) / 2;
  };
  const sortBy = (row: number[], ns: (i: number) => number[], fallback: (i: number) => number) => {
    row.sort((a, b) => median(ns(a), fallback(a)) - median(ns(b), fallback(b)) || fallback(a) - fallback(b) || a - b);
    place(row);
  };
  for (const row of rows) sortBy(row, (i) => parents[i]!, () => 0);
  for (let l = rows.length - 2; l >= 0; l--) sortBy(rows[l]!, (i) => kids[i]!, (i) => y[i]!);
  for (let l = 1; l < rows.length; l++) sortBy(rows[l]!, (i) => parents[i]!, (i) => y[i]!);
  return parents.map((_, i) => ({ x: layer[i]! * COL_W, y: y[i]! }));
}

export function placeNew(pos: Pos[], ps: number[]): Pos {
  const x = Math.max(...ps.map((p) => pos[p]!.x)) + COL_W;
  let y = pos[ps[0]!]!.y;
  while (pos.some((q) => q.x === x && Math.abs(q.y - y) < ROW_H)) y += ROW_H;
  return { x, y };
}

const orient = (a: Pos, b: Pos, c: Pos) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

export function edgeCrossings(pos: Pos[], parents: number[][]): number {
  const segs = parents.flatMap((ps, c) => ps.map((p) => ({ p, c, a: { x: pos[p]!.x + NODE_W, y: pos[p]!.y + NODE_H / 2 }, b: { x: pos[c]!.x, y: pos[c]!.y + NODE_H / 2 } })));
  let n = 0;
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      const s = segs[i]!;
      const t = segs[j]!;
      if (s.p === t.p || s.c === t.c) continue;
      if (orient(s.a, s.b, t.a) * orient(s.a, s.b, t.b) < 0 && orient(t.a, t.b, s.a) * orient(t.a, t.b, s.b) < 0) n++;
    }
  return n;
}

export const LAYOUTS = ["auto-layout after every change", "place new nodes, keep the rest", "place new nodes, tidy up on request"] as const;
export type Layout = (typeof LAYOUTS)[number];

const dist = (a: Pos, b: Pos) => Math.hypot(a.x - b.x, a.y - b.y);

export function editing(parents: number[][], how: Layout): { editsThatMoved: number; movedPerEdit: number; crossings: number; height: number; tidyMove: number } {
  let pos: Pos[] = [{ x: 0, y: 0 }];
  let editsThatMoved = 0;
  let moved = 0;
  for (let k = 2; k <= parents.length; k++) {
    if (how === LAYOUTS[0]) {
      const next = layered(parents.slice(0, k));
      const n = pos.filter((p, i) => dist(p, next[i]!) > 0).length;
      if (n) editsThatMoved++;
      moved += n;
      pos = next;
    } else pos = [...pos, placeNew(pos, parents[k - 1]!)];
  }
  const final = how === LAYOUTS[1] ? pos : layered(parents);
  const tidyMove = how === LAYOUTS[2] ? pos.filter((p, i) => dist(p, final[i]!) > 0).length : 0;
  const ys = final.map((p) => p.y);
  return { editsThatMoved, movedPerEdit: moved / (parents.length - 1), crossings: edgeCrossings(final, parents), height: Math.max(...ys) - Math.min(...ys) + NODE_H, tidyMove };
}

type PortSpec = { inputs: Record<string, { type: string; required?: boolean; many?: boolean }>; outputs: Record<string, string> };
type PortEdge = { from: { node: string; port: string }; to: { node: string; port: string } };
type Problem =
  | { kind: "unknown-port"; edge: number }
  | { kind: "type-mismatch"; edge: number; from: string; to: string }
  | { kind: "too-many" | "missing-input"; node: string; port: string }
  | { kind: "cycle"; nodes: string[] };

export function validateGraph(nodes: { id: string; type: string }[], edges: PortEdge[], portTypes: Record<string, PortSpec>): Problem[] {
  const spec = new Map(nodes.map((n) => [n.id, portTypes[n.type]]));
  const unknown: Problem[] = [];
  const mismatch: Problem[] = [];
  const valid: PortEdge[] = [];
  edges.forEach((e, i) => {
    const out = spec.get(e.from.node)?.outputs[e.from.port];
    const inp = spec.get(e.to.node)?.inputs[e.to.port];
    if (!out || !inp) return unknown.push({ kind: "unknown-port", edge: i });
    valid.push(e);
    if (out !== "any" && inp.type !== "any" && out !== inp.type) mismatch.push({ kind: "type-mismatch", edge: i, from: out, to: inp.type });
  });
  const tooMany: Problem[] = [];
  const missing: Problem[] = [];
  for (const n of nodes)
    for (const [port, p] of Object.entries(spec.get(n.id)?.inputs ?? {})) {
      const k = valid.filter((e) => e.to.node === n.id && e.to.port === port).length;
      if (k > 1 && !p.many) tooMany.push({ kind: "too-many", node: n.id, port });
      if (k === 0 && p.required) missing.push({ kind: "missing-input", node: n.id, port });
    }
  const reach = (start: string) => {
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length) {
      const n = stack.pop()!;
      for (const e of valid) if (e.from.node === n && !seen.has(e.to.node)) {
        seen.add(e.to.node);
        stack.push(e.to.node);
      }
    }
    return seen;
  };
  const reaches = new Map(nodes.map((n) => [n.id, reach(n.id)]));
  const cycles: Problem[] = [];
  const done = new Set<string>();
  for (const n of nodes) {
    if (done.has(n.id) || !reaches.get(n.id)!.has(n.id)) continue;
    const group = nodes.filter((m) => m.id === n.id || (reaches.get(n.id)!.has(m.id) && reaches.get(m.id)!.has(n.id))).map((m) => m.id);
    group.forEach((id) => done.add(id));
    cycles.push({ kind: "cycle", nodes: group });
  }
  return [...unknown, ...mismatch, ...tooMany, ...missing, ...cycles];
}

export function crossings(layers: string[][], edges: [string, string][]): { before: number; after: number; layers: string[][] } {
  const count = (ls: string[][]) => {
    const at = new Map(ls.flatMap((l, li) => l.map((n, i) => [n, [li, i] as const])));
    let n = 0;
    for (let i = 0; i < edges.length; i++)
      for (let j = i + 1; j < edges.length; j++) {
        const [a, b] = edges[i]!.map((x) => at.get(x)!);
        const [c, d] = edges[j]!.map((x) => at.get(x)!);
        if (a![0] === c![0] && (a![1] - c![1]) * (b![1] - d![1]) < 0) n++;
      }
    return n;
  };
  const sweep = (ls: string[][], li: number, ref: number) => {
    const pos = new Map(ls[ref]!.map((n, i) => [n, i]));
    const bary = (n: string, cur: number) => {
      const ns = edges.flatMap(([u, v]) => (u === n && pos.has(v) ? [pos.get(v)!] : v === n && pos.has(u) ? [pos.get(u)!] : []));
      return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : cur;
    };
    ls[li] = ls[li]!.map((n, i) => ({ n, i, b: bary(n, i) })).sort((x, y) => x.b - y.b || x.i - y.i).map((x) => x.n);
  };
  const before = count(layers);
  let best = { after: before, layers: layers.map((l) => [...l]) };
  const work = layers.map((l) => [...l]);
  for (let round = 0; round < 4; round++) {
    let improved = false;
    for (const down of [true, false]) {
      if (down) for (let i = 1; i < work.length; i++) sweep(work, i, i - 1);
      else for (let i = work.length - 2; i >= 0; i--) sweep(work, i, i + 1);
      const c = count(work);
      if (c < best.after) {
        best = { after: c, layers: work.map((l) => [...l]) };
        improved = true;
      }
    }
    if (!improved) break;
  }
  return { before, ...best };
}
