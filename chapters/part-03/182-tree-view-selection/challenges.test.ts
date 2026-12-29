import { describe, expect, it } from "vitest";

const rows = ["docs", "drafts", "index", "data", "images"].map((id, i) => ({ id, level: 1, pos: i + 1, size: 5 }));
const labelOf = (id: string) => id[0]!.toUpperCase() + id.slice(1);

describe("Challenge 1: type to jump to a row", () => {
  it("finds the next match, wraps round and cycles on a repeated letter", async () => {
    // @ts-expect-error challenge
    const { typeAhead } = await import("./tree-view-selection.js");
    // One letter starts after the focused row, so pressing it again moves on.
    expect(typeAhead(rows, labelOf, "docs", "d")).toBe("drafts");
    expect(typeAhead(rows, labelOf, "drafts", "d")).toBe("data");
    expect(typeAhead(rows, labelOf, "data", "d")).toBe("docs");
    expect(typeAhead(rows, labelOf, "drafts", "dd")).toBe("data");
    // More letters keep the focused row while it still matches.
    expect(typeAhead(rows, labelOf, "drafts", "dr")).toBe("drafts");
    expect(typeAhead(rows, labelOf, "drafts", "da")).toBe("data");
    expect(typeAhead(rows, labelOf, "drafts", "IM")).toBe("images");
    expect(typeAhead(rows, labelOf, "drafts", "zz")).toBe("drafts");
  });
});

describe("Challenge 2: the rows a shift click covers", () => {
  it("takes everything between the two, in screen order", async () => {
    // @ts-expect-error challenge
    const { rangeBetween } = await import("./tree-view-selection.js");
    expect(rangeBetween(rows, "drafts", "data")).toEqual(["drafts", "index", "data"]);
    expect(rangeBetween(rows, "data", "drafts")).toEqual(["drafts", "index", "data"]);
    expect(rangeBetween(rows, "index", "index")).toEqual(["index"]);
    // An end that is hidden in a closed folder is not a range.
    expect(rangeBetween(rows, "gone", "data")).toBeNull();
    expect(rangeBetween(rows, "docs", "gone")).toBeNull();
  });
});
