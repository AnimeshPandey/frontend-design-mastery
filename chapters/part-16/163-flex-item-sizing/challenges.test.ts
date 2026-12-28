import { describe, expect, it } from "vitest";

describe("Challenge 1: read the flex shorthand", () => {
  it("fills in what the shorthand leaves out, as browsers compute it", async () => {
    // @ts-expect-error challenge
    const { parseFlex } = await import("./flex-item-sizing.js");
    const cases: Array<[string, number, number, string]> = [
      ["initial", 0, 1, "auto"],
      ["auto", 1, 1, "auto"],
      ["none", 0, 0, "auto"],
      ["2", 2, 1, "0%"],
      ["0", 0, 1, "0%"],
      ["2 3", 2, 3, "0%"],
      ["30px", 1, 1, "30px"],
      ["2 30px", 2, 1, "30px"],
      ["30px 2", 2, 1, "30px"],
      ["2 3 10%", 2, 3, "10%"],
      ["30px 2 3", 2, 3, "30px"],
      ["1 auto", 1, 1, "auto"],
    ];
    for (const [value, grow, shrink, basis] of cases) expect([value, parseFlex(value)]).toEqual([value, { grow, shrink, basis }]);
  });
});

describe("Challenge 2: break items into flex lines", () => {
  it("wraps before the item that no longer fits, counting gaps and limits", async () => {
    // @ts-expect-error challenge
    const { flexLines } = await import("./flex-item-sizing.js");
    expect(flexLines([{ basis: 100 }, { basis: 100 }, { basis: 100 }], 250, 0)).toEqual([[0, 1], [2]]);
    expect(flexLines([{ basis: 100 }, { basis: 100 }], 200, 0)).toEqual([[0, 1]]);
    expect(flexLines([{ basis: 100 }, { basis: 100 }], 200, 8)).toEqual([[0], [1]]);
    // A min-width larger than the basis counts, and so does a max-width smaller than it.
    expect(flexLines([{ basis: 0, min: 150 }, { basis: 0, min: 150 }], 250, 0)).toEqual([[0], [1]]);
    expect(flexLines([{ basis: 500, max: 100 }, { basis: 100 }], 250, 0)).toEqual([[0, 1]]);
    // An item wider than the container still gets a line of its own.
    expect(flexLines([{ basis: 40 }, { basis: 900 }, { basis: 40 }], 250, 0)).toEqual([[0], [1], [2]]);
    expect(flexLines([], 250, 0)).toEqual([]);
  });
});
