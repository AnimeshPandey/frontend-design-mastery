import type { Rng } from "../../../lib/rng.js";

export const ROWS = 2_000;
export const COLS = 50;
export const INPUT_COLS = 10;
export const EVAL_US = 5;

export type Range = { col: number; from: number; to: number };
export type Sheet = { deps: number[][]; ranges: Range[][]; volatile: number[]; formulas: number[]; assumptions: number[] };

export const id = (row: number, col: number) => row * COLS + col;

export function sheet(rng: Rng): Sheet {
  const n = ROWS * COLS;
  const deps: number[][] = Array.from({ length: n }, () => []);
  const ranges: Range[][] = Array.from({ length: n }, () => []);
  const assumptions = Array.from({ length: 20 }, (_, i) => id(Math.floor(i / INPUT_COLS), i % INPUT_COLS));
  const formulas: number[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = INPUT_COLS; c < COLS; c++) {
      const cell = id(r, c);
      formulas.push(cell);
      if (r >= ROWS - 10) {
        const from = rng.int(0, ROWS - 111);
        ranges[cell]!.push({ col: rng.int(0, COLS - 1), from, to: rng.int(from + 99, ROWS - 11) });
      } else if (r % 50 === 49) ranges[cell]!.push({ col: c, from: r - 49, to: r - 1 });
      else {
        const k = rng.int(1, 3);
        for (let i = 0; i < k; i++) deps[cell]!.push(id(r, rng.int(Math.max(0, c - 5), c - 1)));
        if (r >= 2 && rng.next() < 0.1) deps[cell]!.push(assumptions[rng.int(0, assumptions.length - 1)]!);
        if (r > 0 && rng.next() < 0.05) deps[cell]!.push(id(rng.int(0, r - 1), rng.int(0, COLS - 1)));
        deps[cell] = [...new Set(deps[cell])];
      }
    }
  }
  const volatile = new Set<number>();
  while (volatile.size < 200) volatile.add(id(rng.int(0, ROWS - 11), rng.int(INPUT_COLS, COLS - 1)));
  return { deps, ranges, volatile: [...volatile].sort((a, b) => a - b), formulas, assumptions };
}

export function precedents(s: Sheet, cell: number): number[] {
  const out = [...s.deps[cell]!];
  for (const r of s.ranges[cell]!) for (let row = r.from; row <= r.to; row++) out.push(id(row, r.col));
  return out;
}

export function dependents(s: Sheet): number[][] {
  const out: number[][] = Array.from({ length: s.deps.length }, () => []);
  for (const f of s.formulas) for (const p of precedents(s, f)) out[p]!.push(f);
  return out;
}

export function reach(down: number[][], from: number[]): number[] {
  const seen = new Set<number>();
  const stack = [...from];
  while (stack.length) for (const d of down[stack.pop()!]!) if (!seen.has(d)) {
    seen.add(d);
    stack.push(d);
  }
  return [...seen].sort((a, b) => a - b);
}

export function discoveryOrder(s: Sheet, down: number[][], edited: number): { evals: number; wrong: number } {
  const pos = new Map<number, number>([[edited, -1]]);
  const order: number[] = [];
  for (let i = -1; i < order.length; i++) {
    for (const d of down[i < 0 ? edited : order[i]!]!) if (!pos.has(d)) {
      pos.set(d, order.length);
      order.push(d);
    }
  }
  const wrong = new Set<number>();
  for (const v of order) if (precedents(s, v).some((u) => pos.has(u) && (pos.get(u)! > pos.get(v)! || wrong.has(u)))) wrong.add(v);
  return { evals: order.length, wrong: wrong.size };
}

export function edits(rng: Rng, s: Sheet, n: number): number[] {
  return Array.from({ length: n }, () => (rng.next() < 0.1 ? s.assumptions[rng.int(0, s.assumptions.length - 1)]! : id(rng.int(2, ROWS - 1), rng.int(0, INPUT_COLS - 1))));
}

export const POST_MS = 0.1;
export const TRANSFER_US = 0.2;
export const FRAME_MS = 16;
export const THREADS = ["main thread, recalculate everything", "main thread, dirty cells in order", "calculation worker, dirty cells in order", "calculation worker, twice as fast"] as const;
export type Thread = (typeof THREADS)[number];

export function timing(evals: number, all: number, how: Thread): { blockedMs: number; visibleMs: number } {
  const calc = ((how === "main thread, recalculate everything" ? all : evals) * EVAL_US) / 1000 / (how === "calculation worker, twice as fast" ? 2 : 1);
  if (how.startsWith("main thread")) return { blockedMs: calc, visibleMs: calc };
  return { blockedMs: POST_MS, visibleMs: POST_MS * 2 + calc + (evals * TRANSFER_US) / 1000 };
}

export const STORES = ["expand every range into cell edges", "one node per range, scan all ranges", "one node per range, indexed by column"] as const;
export type Store = (typeof STORES)[number];

export function storage(s: Sheet, changed: number[], how: Store): { entries: number; checks: number } {
  const all = s.formulas.flatMap((f) => s.ranges[f]!);
  const cellEdges = s.formulas.reduce((n, f) => n + s.deps[f]!.length, 0);
  if (how === "expand every range into cell edges") return { entries: cellEdges + all.reduce((n, r) => n + r.to - r.from + 1, 0), checks: 0 };
  if (how === "one node per range, scan all ranges") return { entries: cellEdges + all.length, checks: changed.length * all.length };
  const perCol = new Map<number, number>();
  for (const r of all) perCol.set(r.col, (perCol.get(r.col) ?? 0) + 1);
  return { entries: cellEdges + all.length, checks: changed.reduce((n, c) => n + (perCol.get(c % COLS) ?? 0), 0) };
}
