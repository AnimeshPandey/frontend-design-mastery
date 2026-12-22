import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DELIVERY, applyIndexOp, createRga, deliver, interleave, runSeed } from "./crdt-and-ot-basics.js";

describe("sequence CRDT", () => {
  it("inserts and deletes locally like a string", () => {
    const d = createRga(0, "abc");
    d.insert(1, "x");
    d.delete(3);
    expect(d.text()).toBe("axb");
    expect(d.tombstones()).toBe(1);
  });

  it("applying the same insert twice changes nothing", () => {
    const a = createRga(0, "");
    const op = a.insert(0, "q");
    a.apply(op);
    expect(a.text()).toBe("q");
  });

  it("property: every seeded delivery order converges and keeps every edit", () => {
    for (let seed = 0; seed < 300; seed++) {
      const r = runSeed(mulberry32(seed));
      if (!r.crdt.converged || !r.crdt.intentKept) throw new Error(`seed ${seed} diverged`);
    }
  });
});

describe("baselines", () => {
  it("index ops clamp past the end", () => {
    expect(applyIndexOp("ab", { type: "ins", pos: 9, ch: "c" })).toBe("abc");
    expect(applyIndexOp("ab", { type: "del", pos: 0, ch: "a" })).toBe("b");
  });

  it("interleave keeps each list's order", () => {
    const out = interleave(mulberry32(1), [[1, 2, 3], [10, 20]]);
    expect(out.filter((x) => x < 10)).toEqual([1, 2, 3]);
    expect(out.filter((x) => x >= 10)).toEqual([10, 20]);
  });

  it("property: last writer wins always agrees but drops other replicas' edits", () => {
    for (let seed = 0; seed < 100; seed++) {
      const r = runSeed(mulberry32(seed));
      expect(r.lww.converged).toBe(true);
      expect(r.lww.intentKept).toBe(false);
    }
  });
});

describe("deliver", () => {
  it("skips, holds or relays an edit that overtakes the one it was typed after", () => {
    const keys = [
      { at: 0, r: 0, u: 0.99, del: false },
      { at: 50, r: 0, u: 0.99, del: false },
      { at: 100, r: 1, u: 0.99, del: false },
    ];
    const lat = [
      [0, 10, 300, 5],
      [0, 10, 100, 5],
      [10, 0, 10, 5],
    ];
    expect(DELIVERY.map((d) => deliver(keys, lat, d))).toEqual([
      { agree: false, lost: 2, held: 0, ms: 82.5 },
      { agree: false, lost: 1, held: 1, ms: 116 },
      { agree: true, lost: 0, held: 2, ms: 130 },
      { agree: true, lost: 0, held: 0, ms: 135 },
    ]);
  });
});
