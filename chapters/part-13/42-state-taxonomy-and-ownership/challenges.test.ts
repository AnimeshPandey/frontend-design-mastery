import { describe, expect, it } from "vitest";
import { initialState, reduce, type OwnedState } from "./state-taxonomy-and-ownership.js";

describe("Challenge 1 — memoized selector", () => {
  it("recomputes only when an input selector returns a new reference", async () => {
    // @ts-expect-error challenge
    const { createSelector } = await import("./state-taxonomy-and-ownership.js");
    const visible = createSelector(
      [(s: OwnedState) => s.items, (s: OwnedState) => s.filter],
      (items: OwnedState["items"], filter: OwnedState["filter"]) =>
        items.filter((i) => filter === "all" || (filter === "done") === i.done),
    );
    let s = reduce(initialState, { type: "add", title: "a" });
    const first = visible(s);
    expect(visible(s)).toBe(first);
    s = reduce(s, { type: "select", id: 1 });
    expect(visible(s)).toBe(first);
    expect(visible.recomputations()).toBe(1);
    s = reduce(s, { type: "filter", filter: "done" });
    expect(visible(s)).toEqual([]);
    expect(visible.recomputations()).toBe(2);
  });
});

describe("Challenge 2 — ownership checker", () => {
  it("reports keys with two owners, writes by non-owners and keys nobody owns", async () => {
    // @ts-expect-error challenge
    const { checkOwnership } = await import("./state-taxonomy-and-ownership.js");
    const violations = checkOwnership([
      { name: "cart", owns: ["cartItems"], writes: ["cartItems"] },
      { name: "header", owns: ["cartCount"], writes: ["cartCount"] },
      { name: "checkout", owns: ["cartItems"], writes: ["cartItems", "cartCount"] },
      { name: "search", owns: [], writes: ["query"] },
    ]);
    expect(violations).toEqual([
      { key: "cartCount", kind: "non-owner write", modules: ["checkout"] },
      { key: "cartItems", kind: "multiple owners", modules: ["cart", "checkout"] },
      { key: "query", kind: "unowned", modules: ["search"] },
    ]);
  });
});
