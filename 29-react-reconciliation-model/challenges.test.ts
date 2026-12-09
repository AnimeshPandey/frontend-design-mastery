import { describe, expect, it } from "vitest";

describe("Challenge 1 — keyed list move", () => {
  it("moves preserve fiber identity by key", async () => {
    // @ts-expect-error challenge
    const { createKeyedReconciler, h } = await import("./react-reconciliation-model.js");
    const r = createKeyedReconciler();
    r.render(h("ul", {}, [h("li", {}, [], "a"), h("li", {}, [], "b")]));
    const stats = r.render(h("ul", {}, [h("li", {}, [], "b"), h("li", {}, [], "a")]));
    expect(stats.moves).toBe(2);
    expect(stats.creates).toBe(0);
  });
});

describe("Challenge 2 — memo comparator", () => {
  it("custom comparator can bail out on deep equal", async () => {
    // @ts-expect-error challenge
    const { createMemoReconciler, h } = await import("./react-reconciliation-model.js");
    const r = createMemoReconciler((a, b) => JSON.stringify(a) === JSON.stringify(b));
    r.render(h("App", { obj: { a: 1 } }, []));
    const s = r.render(h("App", { obj: { a: 1 } }, []));
    expect(s.childWork).toBe(0);
  });
});
