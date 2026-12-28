import { describe, expect, it } from "vitest";

describe("Challenge 1: pick a part size that fits the storage limits", () => {
  it("takes the smallest size that stays within the part count", async () => {
    // @ts-expect-error challenge
    const { choosePartSize } = await import("./resumable-uploads.js");
    const limits = { min: 5, max: 100, maxParts: 10 };
    expect(choosePartSize(20, limits)).toBe(5);
    expect(choosePartSize(50, limits)).toBe(5);
    expect(choosePartSize(51, limits)).toBe(6);
    expect(choosePartSize(1000, limits)).toBe(100);
    expect(() => choosePartSize(1001, limits)).toThrow(RangeError);
  });
});

describe("Challenge 2: find the byte ranges the server still needs", () => {
  it("merges overlaps and returns the gaps in order", async () => {
    // @ts-expect-error challenge
    const { missingRanges } = await import("./resumable-uploads.js");
    expect(missingRanges(100, [])).toEqual([[0, 100]]);
    expect(missingRanges(100, [[0, 100]])).toEqual([]);
    expect(missingRanges(100, [[60, 80], [0, 20], [10, 30]])).toEqual([[30, 60], [80, 100]]);
    expect(missingRanges(100, [[0, 90], [20, 40]])).toEqual([[90, 100]]);
    expect(missingRanges(0, [])).toEqual([]);
  });
});
