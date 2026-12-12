/**
 * Challenges for chapter 14.
 */
import { describe, expect, it } from "vitest";

describe("Challenge 1 — typeahead jump-to-letter", () => {
  it("jumps active index to the next matching label", async () => {
    // @ts-expect-error challenge export
    const { createListboxWithTypeahead } = await import(
      "./selection-and-focus.js"
    );
    const list = createListboxWithTypeahead({
      labels: ["Apple", "Apricot", "Banana", "Blueberry", "Cherry"],
    });
    list.typeChar("b");
    expect(list.activeIndex).toBe(2);
    list.typeChar("b");
    expect(list.activeIndex).toBe(3);
  });
});

describe("Challenge 2 — nested composite widgets", () => {
  it("routes keys to the focused child composite", async () => {
    // @ts-expect-error challenge export
    const { createComposite } = await import("./selection-and-focus.js");
    const root = createComposite({
      children: [
        { id: "menu", size: 3 },
        { id: "toolbar", size: 2 },
      ],
    });
    root.focusChild("toolbar");
    root.handleKey("ArrowRight");
    expect(root.activeChildId).toBe("toolbar");
    expect(root.child("toolbar").activeIndex).toBe(1);
  });
});
