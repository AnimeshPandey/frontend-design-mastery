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
