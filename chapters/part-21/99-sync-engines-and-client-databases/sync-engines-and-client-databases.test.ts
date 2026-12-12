import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { BOOTSTRAPS, CACHE_ROWS, ISSUES, RTT, STORED_BYTES, SYNCS, apply, boot, session, sync, views, writeRows } from "./sync-engines-and-client-databases.js";

const v = (key: number, rows: number) => ({ key, rows });

describe("sync engines and client databases", () => {
  it("bootstraps the whole workspace, the first view, or only what queries need", () => {
    expect(boot([v(1, 100)], BOOTSTRAPS[0])).toMatchObject({ firstMs: RTT + 8_000, waits: 0, stored: ISSUES * STORED_BYTES });
    expect(boot([v(1, 100), v(2, 100)], BOOTSTRAPS[1])).toMatchObject({ firstMs: RTT + 16, waits: 1, waitMs: RTT + 16 });
    expect(boot([v(1, 100), v(2, 100), v(1, 100)], BOOTSTRAPS[2])).toMatchObject({ waits: 1, waitMs: RTT + 16 });
  });

  it("query-driven sync evicts the least recently used views past its row budget", () => {
    const r = boot([v(1, 6_000), v(2, 6_000), v(1, 6_000)], BOOTSTRAPS[2]);
    expect(r.waits).toBe(2);
    expect(r.stored).toBeLessThanOrEqual(CACHE_ROWS * STORED_BYTES);
  });

  it("applies status, label and estimate operations", () => {
    const r = { status: 0, labels: 0, est: 2 };
    expect([apply(r, { id: 1, row: 0, kind: "status", arg: 3 }), apply(r, { id: 2, row: 0, kind: "label", arg: 4 }), apply(r, { id: 3, row: 0, kind: "bump", arg: 2 })]).toEqual([
      { status: 3, labels: 0, est: 2 },
      { status: 0, labels: 16, est: 2 },
      { status: 0, labels: 0, est: 4 },
    ]);
  });

  it("batches writes: fewer transactions, longer reads waiting, more rows redone", () => {
    expect(writeRows(1_000, 1)).toEqual({ transactions: 1_000, ms: 1_520, readWaitMs: 1.52, redo: 1 });
    expect(writeRows(1_000, 300)).toEqual({ transactions: 4, ms: 26, readWaitMs: 7.5, redo: 300 });
  });

  it("property: rebasing never shows a wrong view or loses an edit, and operations never lose one", () => {
    for (let seed = 0; seed < 15; seed++) {
      expect(sync(mulberry32(seed), SYNCS[2], 300)).toEqual({ outOfStep: 0, vanished: 0, overwrites: 0, pointsLost: 0 });
      expect(sync(mulberry32(seed), SYNCS[1], 300)).toMatchObject({ overwrites: 0, pointsLost: 0 });
      expect(sync(mulberry32(seed), SYNCS[0], 300).pointsLost).toBeGreaterThanOrEqual(0);
      const nav = session(mulberry32(seed), views(mulberry32(seed + 100)));
      expect(boot(nav, BOOTSTRAPS[2]).stored).toBeLessThan(boot(nav, BOOTSTRAPS[0]).stored);
      expect(boot(nav, BOOTSTRAPS[1]).waits).toBeLessThanOrEqual(boot(nav, BOOTSTRAPS[2]).waits);
    }
  });
});
