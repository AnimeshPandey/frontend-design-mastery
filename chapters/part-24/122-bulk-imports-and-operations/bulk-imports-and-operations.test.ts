import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { IMPORT, MATCHING, ROWS, SELECT, UNDO, bulkEdit, files, importFile, imports, selections, undo, wrongImports, type Selection, type WrongImport } from "./bulk-imports-and-operations.js";

describe("bulk imports and operations", () => {
  it("duplicates rows only when retries or re-runs cannot be recognized", () => {
    const r = mulberry32(7);
    const rows = Array.from({ length: ROWS }, () => ({ bad: r.next() < 0.02, net: r.next() }));
    const ambiguous = rows.filter((x) => !x.bad && x.net >= 0.002 && x.net < 0.003).length;
    const before = rows.slice(0, ROWS / 2).filter((x) => !x.bad).length;
    expect(importFile({ seed: 7, closeAt: null }, IMPORT[1]).duplicates).toBe(ambiguous);
    expect(importFile({ seed: 7, closeAt: 0.5 }, IMPORT[1]).duplicates).toBe(ambiguous + before);
    expect(IMPORT.map((p) => importFile({ seed: 7, closeAt: 0.5 }, p).duplicates).filter((d, i) => i !== 1)).toEqual([0, 0, 0]);
    expect(importFile({ seed: 7, closeAt: null }, IMPORT[3])).toMatchObject({ written: 0, allErrors: 3 });
    expect(importFile({ seed: 7, closeAt: null }, IMPORT[2]).written).toBe(rows.filter((x) => !x.bad).length);
  });

  it("misses, goes stale or reaches unseen rows depending on what select all sends", () => {
    const leave = Array.from({ length: MATCHING }, () => Infinity);
    leave[0] = 1;
    leave[6_000] = 400;
    leave[MATCHING - 1] = 100;
    const s: Selection = { leave, enter: [{ at: 100, pos: 0.5 }, { at: 500, pos: 0.5 }] };
    expect(SELECT.map((p) => bulkEdit([s], p))).toEqual([
      { missed: 11_949, stale: 0, unseen: 0, wait: 0 },
      { missed: 0, stale: 2, unseen: 0, wait: 72 },
      { missed: 0, stale: 0, unseen: 1, wait: 0 },
      { missed: 0, stale: 0, unseen: 0, wait: 0 },
    ]);
  });

  it("trades lost edits against rows left wrong when undoing", () => {
    const w: WrongImport = { days: 1, backupAge: 0.5, created: 30_000, editedCreated: 10, editedUpdated: 5, support: 6 };
    expect(UNDO.map((p) => undo([w], p))).toEqual([
      { silent: 0, listed: 0, lost: 3_015, hours: 6 },
      { silent: 20_000, listed: 0, lost: 10, hours: 0 },
      { silent: 0, listed: 0, lost: 15, hours: 0 },
      { silent: 0, listed: 15, lost: 0, hours: 0 },
    ]);
  });

  it("property: keyed batches never duplicate, a snapshot never surprises, and a careful undo never loses an edit", () => {
    for (let seed = 0; seed < 3; seed++) {
      const fs = files(mulberry32(seed), 5);
      const im = IMPORT.map((p) => imports(fs, p));
      expect(im[2]!.duplicates + im[3]!.duplicates).toBe(0);
      expect(im[3]!.allErrors).toBeLessThan(im[2]!.allErrors);
      expect(im[2]!.allErrors).toBeLessThan(im[1]!.allErrors);
      expect(im[1]!.duplicates).toBeGreaterThanOrEqual(im[2]!.duplicates);
      const ss = selections(mulberry32(seed + 1), 3);
      expect(bulkEdit(ss, SELECT[3])).toEqual({ missed: 0, stale: 0, unseen: 0, wait: 0 });
      expect(bulkEdit(ss, SELECT[0]).missed).toBeGreaterThan(MATCHING - 100);
      const ws = wrongImports(mulberry32(seed + 2), 3);
      const u = UNDO.map((p) => undo(ws, p));
      expect(u[3]!.lost).toBe(0);
      expect(u[3]!.listed).toBe(u[2]!.lost);
      expect(u[1]!.lost).toBeLessThanOrEqual(u[2]!.lost);
      expect(u[0]!.lost).toBeGreaterThan(u[2]!.lost);
    }
  });
});
