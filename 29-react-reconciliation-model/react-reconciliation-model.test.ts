import { describe, expect, it } from "vitest";
import { createReconciler, h } from "./react-reconciliation-model.js";

describe("reconciler model", () => {
  it("same props → 0 child work", () => {
    const r = createReconciler();
    const tree = h("App", { x: 1 }, [h("C", { n: 1 })]);
    r.render(tree);
    const second = r.render(h("App", { x: 1 }, [h("C", { n: 1 })]));
    expect(second.childWork).toBe(0);
    expect(second.bailouts).toBeGreaterThanOrEqual(1);
  });

  it("prop change walks children", () => {
    const r = createReconciler();
    r.render(h("App", { x: 1 }, [h("C", { n: 1 }), h("C", { n: 2 })]));
    const next = r.render(h("App", { x: 2 }, [h("C", { n: 1 }), h("C", { n: 2 })]));
    expect(next.childWork).toBe(2);
  });
});
