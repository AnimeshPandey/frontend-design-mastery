import { describe, expect, it } from "vitest";
import { EXPANSIONS, createReflowModel, labelPx, toolbarIssues } from "./rtl-reflow-layout.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("rtl reflow", () => {
  it("flags physical props under rtl", () => {
    const m = createReflowModel();
    const audit = m.audit([
      { id: "1", left: 10 },
      { id: "2", insetInlineStart: 10 },
    ]);
    expect(audit.physicalBugs).toBeGreaterThanOrEqual(1);
    expect(audit.logicalOk).toBeGreaterThanOrEqual(1);
  });

  it("mirrors logical inline-start in rtl", () => {
    const m = createReflowModel("rtl");
    const r = m.layout({ id: "x", insetInlineStart: 20 }, 100);
    expect(r.inlineStart).toBe(80);
    expect(r.bug).toBe(false);
  });
});

describe("property: logical properties mirror, physical ones do not", () => {
  it("a logical inset mirrors exactly in RTL, and every physical-only box is flagged", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const w = rng.int(100, 2_000);
      const start = rng.int(0, w);
      const ltr = createReflowModel("ltr").layout({ id: "l", insetInlineStart: start }, w);
      const rtl = createReflowModel("rtl").layout({ id: "l", insetInlineStart: start }, w);
      expect(ltr.inlineStart).toBe(start);
      expect(rtl.inlineStart).toBe(w - start);
      expect(rtl.bug).toBe(false);
      const boxes = Array.from({ length: rng.int(1, 10) }, (_, i) => (rng.next() < 0.5 ? { id: `p${i}`, left: rng.int(0, 50) } : { id: `g${i}`, insetInlineStart: rng.int(0, 50) }));
      const physical = boxes.filter((b) => "left" in b).length;
      expect(createReflowModel().audit(boxes)).toEqual({ physicalBugs: physical, logicalOk: boxes.length - physical });
    }
  });
});

describe("toolbarIssues", () => {
  it("cuts, wraps or hides labels as translations get longer", () => {
    const bar = [{ lens: [5, 10, 13, 13, 13, 13], noise: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5] }];
    expect(labelPx(5, 1.3, 0.5)).toBe(88);
    expect([0, 1, 2].map((i) => EXPANSIONS.map((e) => toolbarIssues(bar, i, e.factor)))).toEqual([
      [0, 4, 5],
      [0, 1, 1],
      [0, 2, 2],
    ]);
  });
});
