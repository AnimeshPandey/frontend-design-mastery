import { describe, expect, it } from "vitest";
import {
  MEASURES,
  batchedReadWrite,
  frameLayout,
  interleavedReadWrite,
  LayoutModel,
} from "./layout-thrashing.js";

describe("LayoutModel", () => {
  it("forces a layout on each interleaved write/read", () => {
    const stats = interleavedReadWrite(10);
    expect(stats.layouts).toBe(10);
    expect(stats.writes).toBe(10);
    expect(stats.reads).toBe(10);
  });

  it("batching never exceeds interleaved layout count (property)", () => {
    for (const n of [1, 2, 7, 50, 200]) {
      const a = interleavedReadWrite(n);
      const b = batchedReadWrite(n);
      expect(b.layouts).toBeLessThanOrEqual(a.layouts);
      expect(b.layouts).toBe(n === 0 ? 0 : 1);
    }
  });

  it("clean reads do not force layout", () => {
    const m = new LayoutModel();
    m.write(5);
    m.forceLayout();
    const before = m.stats().layouts;
    m.read();
    m.read();
    expect(m.stats().layouts).toBe(before);
  });
});

describe("frameLayout", () => {
  it("charges each forced layout for every node it lays out", () => {
    expect(MEASURES.map((m) => frameLayout(10, m))).toEqual([
      { forced: 10, nodes: 50_000, ms: 100 },
      { forced: 1, nodes: 5_000, ms: 10 },
      { forced: 10, nodes: 250, ms: 0.5 },
      { forced: 0, nodes: 5_000, ms: 10 },
    ]);
  });
});
