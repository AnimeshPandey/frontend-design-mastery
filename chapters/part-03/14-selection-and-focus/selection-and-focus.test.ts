import { describe, expect, it } from "vitest";
import { NAVS, createListbox, reachCost } from "./selection-and-focus.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("ListboxModel / RovingTabindex", () => {
  it("keeps exactly one tabIndex=0 among items", () => {
    const list = createListbox({ size: 8 });
    for (let i = 0; i < 20; i++) {
      list.move(1);
      const zeros = Array.from({ length: list.size }, (_, j) =>
        list.tabIndexFor(j),
      ).filter((t) => t === 0);
      expect(zeros).toHaveLength(1);
      expect(list.tabIndexFor(list.activeIndex)).toBe(0);
    }
  });

  it("wraps arrow movement and tracks aria-activedescendant", () => {
    const list = createListbox({ size: 3, wrap: true });
    expect(list.ariaActiveDescendant()).toBe("option-0");
    list.move(-1);
    expect(list.activeIndex).toBe(2);
    expect(list.ariaActiveDescendant()).toBe("option-2");
  });

  it("does not wrap when wrap=false", () => {
    const list = createListbox({ size: 3, wrap: false });
    list.setActive(0);
    list.move(-1);
    expect(list.activeIndex).toBe(0);
    list.setActive(2);
    list.move(1);
    expect(list.activeIndex).toBe(2);
  });
});

describe("property: roving tabindex under random key presses", () => {
  it("exactly one item is tabbable, it is the active descendant, and wrapping is arithmetic modulo the size", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const size = rng.int(1, 30);
      const wrap = rng.next() < 0.5;
      const lb = createListbox({ size, wrap });
      let expected = 0;
      for (let k = rng.int(0, 50); k > 0; k--) {
        const delta = rng.int(-3, 3);
        lb.move(delta);
        expected = wrap ? (((expected + delta) % size) + size) % size : Math.min(size - 1, Math.max(0, expected + delta));
        expect(lb.activeIndex).toBe(expected);
        expect(Array.from({ length: size }, (_, i) => lb.tabIndexFor(i)).filter((t) => t === 0)).toHaveLength(1);
        expect(lb.ariaActiveDescendant()).toBe(lb.itemId(expected));
      }
    }
  });
});

describe("reachCost", () => {
  it("counts the fewest key presses to each option and the presses to leave the list", () => {
    expect(NAVS.map((x) => reachCost(25, x))).toEqual([
      { meanKeys: 13, worstKeys: 25, passKeys: 26 },
      { meanKeys: 13, worstKeys: 25, passKeys: 2 },
      { meanKeys: 7.2, worstKeys: 13, passKeys: 2 },
      { meanKeys: 3.7, worstKeys: 6, passKeys: 2 },
    ]);
  });
});
