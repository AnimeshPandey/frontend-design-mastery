import { describe, expect, it } from "vitest";
import { createReflowModel } from "./rtl-reflow-layout.js";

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
