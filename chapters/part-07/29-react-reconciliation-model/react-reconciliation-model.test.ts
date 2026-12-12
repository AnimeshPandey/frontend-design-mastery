import { describe, expect, it } from "vitest";
import { STATE_HOMES, createReconciler, h, keystrokeCost, renderPass } from "./react-reconciliation-model.js";
import { mulberry32 } from "../../../lib/rng.js";
import type { VNode } from "./react-reconciliation-model.js";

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

describe("property: bailouts", () => {
  const tree = (rng: ReturnType<typeof mulberry32>, depth: number): VNode =>
    h(`t${rng.int(0, 2)}`, { a: rng.int(0, 3) }, depth > 0 ? Array.from({ length: rng.int(0, 3) }, () => tree(rng, depth - 1)) : []);
  const clone = (n: VNode): VNode => h(n.type, { ...n.props }, n.children.map(clone), n.key);
  it("an equal tree bails out at the root; every visit is a bailout or a commit", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const r = createReconciler();
      const t = tree(rng, 3);
      const first = r.render(t);
      expect(first.renders).toBe(first.bailouts + first.commits);
      expect(r.render(clone(t))).toEqual({ renders: 1, childWork: 0, bailouts: 1, commits: 0 });
      const changed = h(t.type, { a: 99 }, t.children.map(clone));
      const third = r.render(changed);
      expect(third.commits).toBeGreaterThanOrEqual(1);
      expect(third.renders).toBe(third.bailouts + third.commits);
      expect(third.bailouts).toBe(t.children.length);
    }
  });
});

describe("renderPass", () => {
  it("renders a memo child only when its props changed", () => {
    const tree = {
      name: "P",
      costMs: 1,
      trigger: true,
      children: [
        { name: "A", costMs: 1, memo: true },
        { name: "B", costMs: 1, memo: true, propsChange: true, children: [{ name: "C", costMs: 1 }] },
      ],
    };
    expect(renderPass(tree)).toEqual({ renders: 3, compares: 2, ms: 3 });
  });

  it("counts renders per keystroke for each home of the form state", () => {
    expect(STATE_HOMES.map((x) => keystrokeCost(x))).toEqual([
      { renders: 275, compares: 0, ms: 57.1 },
      { renders: 3, compares: 54, ms: 0.608 },
      { renders: 51, compares: 1, ms: 5.102 },
      { renders: 1, compares: 50, ms: 0.2 },
      { renders: 1, compares: 0, ms: 0.1 },
    ]);
  });
});
