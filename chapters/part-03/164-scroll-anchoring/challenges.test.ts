import { describe, expect, it } from "vitest";

describe("Challenge 1: follow the newest message only for a reader at the bottom", () => {
  it("moves a reader who is at the bottom and leaves everyone else alone", async () => {
    // @ts-expect-error challenge
    const { afterAppend } = await import("./scroll-anchor.js");
    const at = (scrollTop: number) => ({ scrollTop, viewport: 600, total: 2000 });
    expect(afterAppend(at(1400), 80, 4)).toBe(1480);
    // A few pixels off the bottom still counts, within the tolerance.
    expect(afterAppend(at(1397), 80, 4)).toBe(1480);
    expect(afterAppend(at(1390), 80, 4)).toBe(1390);
    expect(afterAppend(at(200), 80, 4)).toBe(200);
    // A list shorter than the viewport stays at zero until it overflows.
    expect(afterAppend({ scrollTop: 0, viewport: 600, total: 300 }, 80, 4)).toBe(0);
    expect(afterAppend({ scrollTop: 0, viewport: 600, total: 580 }, 80, 4)).toBe(60);
  });
});

describe("Challenge 2: find a place when the anchor row is gone", () => {
  it("takes the next row that survived, then the one before", async () => {
    // @ts-expect-error challenge
    const { survivingAnchor } = await import("./scroll-anchor.js");
    const before = ["a", "b", "c", "d", "e"];
    expect(survivingAnchor(before, before, "c")).toBe("c");
    expect(survivingAnchor(before, ["a", "b", "d", "e"], "c")).toBe("d");
    expect(survivingAnchor(before, ["a", "b", "e"], "c")).toBe("e");
    expect(survivingAnchor(before, ["a", "b", "new"], "c")).toBe("b");
    expect(survivingAnchor(before, ["x"], "c")).toBeNull();
    expect(survivingAnchor(before, [], "c")).toBeNull();
  });
});
