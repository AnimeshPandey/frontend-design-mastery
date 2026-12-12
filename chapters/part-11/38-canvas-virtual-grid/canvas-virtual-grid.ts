/**
 * Canvas virtual grid — windowed draw + hit-test for 100k cells.
 */

import type { Rng } from "../../../lib/rng.js";
export type GridInput = {
  rows: number;
  cols: number;
  cellW: number;
  cellH: number;
  viewportW: number;
  viewportH: number;
  scrollX: number;
  scrollY: number;
  overscan?: number;
};

export type DrawWindow = {
  rowStart: number;
  rowEnd: number;
  colStart: number;
  colEnd: number;
  drawCalls: number;
  /** Naive DOM node count if one node per cell. */
  domNodesIfMounted: number;
};

export type Hit = { row: number; col: number; id: string } | null;

export function windowGrid(input: GridInput): DrawWindow {
  const overscan = input.overscan ?? 1;
  const { rows, cols, cellW, cellH, viewportW, viewportH, scrollX, scrollY } = input;
  const rowStart = Math.max(0, Math.floor(scrollY / cellH) - overscan);
  const colStart = Math.max(0, Math.floor(scrollX / cellW) - overscan);
  const rowEnd = Math.min(rows, Math.floor((scrollY + viewportH - 1) / cellH) + 1 + overscan);
  const colEnd = Math.min(cols, Math.floor((scrollX + viewportW - 1) / cellW) + 1 + overscan);
  const drawCalls = Math.max(0, rowEnd - rowStart) * Math.max(0, colEnd - colStart);
  return {
    rowStart,
    rowEnd,
    colStart,
    colEnd,
    drawCalls,
    domNodesIfMounted: rows * cols,
  };
}

export function hitTest(
  input: GridInput,
  x: number,
  y: number,
): Hit {
  const { cellW, cellH, scrollX, scrollY, rows, cols } = input;
  const col = Math.floor((x + scrollX) / cellW);
  const row = Math.floor((y + scrollY) / cellH);
  if (row < 0 || col < 0 || row >= rows || col >= cols) return null;
  return { row, col, id: `${row}:${col}` };
}

export const VIEW = { w: 800, h: 600, cellW: 80, cellH: 24, rows: 1000 };
export const TILE = 256;
export const TILE_CAP = 48;
export const DPR = 2;

// Vertical flings at 60 fps: a flick now and then, slowing by 5% a frame.
export function flings(rng: Rng, frames: number): number[] {
  const out: number[] = [];
  let v = 0;
  for (let f = 0; f < frames; f++) {
    if (Math.abs(v) < 50) v = rng.next() < 0.02 ? (rng.next() < 0.7 ? 1 : -1) * (500 + rng.next() * 3500) : 0;
    out.push(Math.round(v / 60));
    v *= 0.95;
  }
  return out;
}

const rowsIn = (top: number, bottom: number) => Math.floor((bottom - 1) / VIEW.cellH) - Math.floor(top / VIEW.cellH) + 1;
const colsIn = (left: number, right: number) => Math.floor((right - 1) / VIEW.cellW) - Math.floor(left / VIEW.cellW) + 1;

export const SCROLL_PAINTS = [
  { how: "redraw every visible cell", kind: "full" },
  { how: "copy the canvas, draw the exposed strip", kind: "blit" },
  { how: `cached ${TILE} px tiles, up to ${TILE_CAP}`, kind: "tiles" },
] as const;
export type ScrollPaint = (typeof SCROLL_PAINTS)[number];

export function scrollRun(dys: number[], p: ScrollPaint) {
  const maxY = VIEW.rows * VIEW.cellH - VIEW.h;
  const cols = colsIn(0, VIEW.w);
  const cache = new Map<number, true>();
  const draws: number[] = [];
  let y = 0;
  for (const raw of dys) {
    const next = Math.min(maxY, Math.max(0, y + raw));
    const dy = next - y;
    y = next;
    if (dy === 0) continue;
    if (p.kind === "full" || (p.kind === "blit" && Math.abs(dy) >= VIEW.h)) draws.push(rowsIn(y, y + VIEW.h) * cols);
    else if (p.kind === "blit") draws.push(1 + (dy > 0 ? rowsIn(y + VIEW.h - dy, y + VIEW.h) : rowsIn(y, y - dy)) * cols);
    else {
      let n = 0;
      for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + VIEW.h - 1) / TILE); ty++) {
        for (let tx = 0; tx * TILE < VIEW.w; tx++) {
          const key = ty * 1000 + tx;
          n++;
          if (cache.has(key)) cache.delete(key);
          else n += rowsIn(ty * TILE, ty * TILE + TILE) * colsIn(tx * TILE, tx * TILE + TILE);
          cache.set(key, true);
          if (cache.size > TILE_CAP) cache.delete(cache.keys().next().value!);
        }
      }
      draws.push(n);
    }
  }
  const sorted = [...draws].sort((a, b) => a - b);
  const memMB = p.kind === "tiles" ? (Math.min(TILE_CAP, cache.size) * TILE * TILE * 4 * DPR * DPR) / 2 ** 20 : (VIEW.w * VIEW.h * 4 * DPR * DPR) / 2 ** 20;
  return {
    frames: draws.length,
    meanDraws: Math.round(draws.reduce((a, b) => a + b, 0) / draws.length),
    p95Draws: sorted[Math.floor(sorted.length * 0.95)]!,
    maxDraws: sorted[sorted.length - 1]!,
    memMB: Math.round(memMB * 10) / 10,
  };
}

export function dirtyDraw(opts: { cells: number; dirty: number[] }) {
  const valid = new Set(opts.dirty.filter((i) => Number.isInteger(i) && i >= 0 && i < opts.cells));
  return { drawCalls: valid.size, skipped: opts.cells - valid.size };
}

export function createA11yMirror() {
  let active: { row: number; col: number; value?: string } | null = null;
  return {
    focus(row: number, col: number, value?: string) {
      active = { row, col, value };
    },
    activeId: () => (active ? `r${active.row}c${active.col}` : null),
    announcement(): string {
      if (!active) return "";
      const base = `Row ${active.row}, column ${active.col}`;
      return active.value === undefined ? base : `${base}: ${active.value}`;
    },
  };
}
