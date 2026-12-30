import { describe, expect, it } from "vitest";
import { highlightRange, truncateToBytes } from "./typing-in-any-language.js";

const bytes = (text: string) => new TextEncoder().encode(text).length;

describe("challenge 1: truncateToBytes", () => {
  it("keeps whole characters that fit", () => {
    expect(truncateToBytes("hello", 3)).toBe("hel");
    expect(truncateToBytes("né", 2)).toBe("n");
    expect(truncateToBytes("né", 3)).toBe("né");
    expect(truncateToBytes("Hi 👨‍👩‍👧", 20)).toBe("Hi ");
    expect(truncateToBytes("Hi 👨‍👩‍👧", 21)).toBe("Hi 👨‍👩‍👧");
  });

  it("does not split a letter from its accent", () => {
    expect(truncateToBytes("e\u0301e\u0301", 4)).toBe("e\u0301");
    expect(truncateToBytes("e\u0301", 2)).toBe("");
  });

  it("is never over the limit and never shorter than it has to be", () => {
    const text = "a é 東京 🇮🇳 की e\u0301 👨‍👩‍👧";
    const parts = Array.from(new Intl.Segmenter().segment(text), (part) => part.segment);
    for (let max = 0; max <= bytes(text); max++) {
      const cut = truncateToBytes(text, max);
      expect(bytes(cut), `at ${max}`).toBeLessThanOrEqual(max);
      expect(text.startsWith(cut), `at ${max}`).toBe(true);
      const next = parts[Array.from(new Intl.Segmenter().segment(cut)).length];
      if (next !== undefined) expect(bytes(cut + next), `at ${max}`).toBeGreaterThan(max);
    }
  });

  it("refuses a limit that is not a whole number of bytes", () => {
    expect(() => truncateToBytes("a", -1)).toThrow(RangeError);
    expect(() => truncateToBytes("a", 1.5)).toThrow(RangeError);
  });
});

describe("challenge 2: highlightRange", () => {
  const marked = (text: string, query: string) => {
    const range = highlightRange(text, query);
    return range && text.slice(...range);
  };

  it("finds a match without its accents and returns offsets in the original", () => {
    expect(highlightRange("Crème brûlée", "brulee")).toEqual([6, 12]);
    expect(marked("Crème brûlée", "CREME")).toBe("Crème");
  });

  it("counts the combining marks of decomposed text", () => {
    expect(highlightRange("Cre\u0300me", "creme")).toEqual([0, 6]);
    expect(highlightRange("Cre\u0300me", "me")).toEqual([4, 6]);
  });

  it("takes the whole of a character that has two code units", () => {
    expect(highlightRange("go 🇮🇳 go", "🇮🇳")).toEqual([3, 7]);
    expect(highlightRange("İstanbul", "istanbul")).toEqual([0, 8]);
  });

  it("finds a Greek word in itself", () => {
    expect(highlightRange("\u039f\u0394\u039f\u03a3", "\u039f\u0394\u039f\u03a3")).toEqual([0, 4]);
  });

  it("returns null when there is no match or no query", () => {
    expect(highlightRange("がっこう", "かっこう")).toBeNull();
    expect(highlightRange("abc", "")).toBeNull();
    expect(highlightRange("abc", "d")).toBeNull();
  });
});
