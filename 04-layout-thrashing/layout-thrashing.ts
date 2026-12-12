/**
 * Model forced synchronous layout: dirty writes + geometry reads thrash.
 */

export type LayoutStats = {
  reads: number;
  writes: number;
  layouts: number;
};

export class LayoutModel {
  private dirty = false;
  private reads = 0;
  private writes = 0;
  private layouts = 0;
  private height = 0;

  /** Geometry read — forces layout if style/DOM is dirty. */
  read(): number {
    this.reads++;
    if (this.dirty) {
      this.layouts++;
      this.dirty = false;
    }
    return this.height;
  }

  /** Style/DOM write — marks layout dirty without computing yet. */
  write(delta = 1): void {
    this.writes++;
    this.height += delta;
    this.dirty = true;
  }

  /** Explicit flush (e.g. getBoundingClientRect). */
  forceLayout(): void {
    if (this.dirty) {
      this.layouts++;
      this.dirty = false;
    }
  }

  stats(): LayoutStats {
    return { reads: this.reads, writes: this.writes, layouts: this.layouts };
  }
}

/** Classic thrash: write then read inside a loop → N layouts. */
export function interleavedReadWrite(n: number, model = new LayoutModel()): LayoutStats {
  for (let i = 0; i < n; i++) {
    model.write(1);
    model.read();
  }
  return model.stats();
}

/** Batch all writes, then all reads → one layout on first read. */
export function batchedReadWrite(n: number, model = new LayoutModel()): LayoutStats {
  for (let i = 0; i < n; i++) model.write(1);
  for (let i = 0; i < n; i++) model.read();
  return model.stats();
}

export const PAGE_NODES = 5_000;
export const ROW_NODES = 25;
export const NODE_LAYOUT_MS = 0.002;

export const MEASURES = [
  { how: "read and write each row in turn", kind: "interleaved" },
  { how: "all writes, then all reads", kind: "batched" },
  { how: "in turn, rows with contain: strict and a fixed size", kind: "contained" },
  { how: "sizes from ResizeObserver after the frame's layout", kind: "observer" },
] as const;
export type Measure = (typeof MEASURES)[number];

// A contained, fixed-size row is its own layout root, so a forced layout covers only that row.
export function frameLayout(rows: number, m: Measure) {
  const forced = m.kind === "interleaved" || m.kind === "contained" ? rows : m.kind === "batched" ? 1 : 0;
  const nodes = m.kind === "interleaved" ? rows * PAGE_NODES : m.kind === "contained" ? rows * ROW_NODES : PAGE_NODES;
  return { forced, nodes, ms: Math.round(nodes * NODE_LAYOUT_MS * 10) / 10 };
}
