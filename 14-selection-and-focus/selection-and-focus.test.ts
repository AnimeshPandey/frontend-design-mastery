import { describe, expect, it } from "vitest";
import { createListbox } from "./selection-and-focus.js";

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
