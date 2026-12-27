import { describe, expect, it } from "vitest";

describe("Challenge 1: chunks that overlap", () => {
  const docs = [{ id: "d", title: "w0", sections: [{ heading: "w1", body: "w2 w3 w4 w5 w6 w7 w8 w9" }] }];

  it("repeats the last words of each chunk at the start of the next and loses none", async () => {
    // @ts-expect-error challenge
    const { overlapped } = await import("./retrieval-you-can-measure.js");
    // with the punctuation the model adds, the words are w0. w1. w2 to w9
    expect(overlapped(4, 2)(docs).map((c: { text: string }) => c.text)).toEqual(["w0. w1. w2 w3", "w2 w3 w4 w5", "w4 w5 w6 w7", "w6 w7 w8 w9"]);
    expect(overlapped(6, 1)(docs).map((c: { id: string; text: string }) => [c.id, c.text])).toEqual([["d-0", "w0. w1. w2 w3 w4 w5"], ["d-1", "w5 w6 w7 w8 w9"]]);
  });

  it("refuses an overlap as large as the chunk", async () => {
    // @ts-expect-error challenge
    const { overlapped } = await import("./retrieval-you-can-measure.js");
    expect(() => overlapped(4, 4)).toThrow(/overlap/);
  });
});

describe("Challenge 2: a measure that cares how good each result is", () => {
  const grades = { best: 3, fine: 1 };

  it("is 1 for the ideal order and less when the order is worse", async () => {
    // @ts-expect-error challenge
    const { ndcgAt } = await import("./retrieval-you-can-measure.js");
    expect(ndcgAt(3, ["best", "fine", "other"], grades)).toBeCloseTo(1);
    // (1 / log2(2) + 3 / log2(3)) / (3 / log2(2) + 1 / log2(3))
    expect(ndcgAt(3, ["fine", "best", "other"], grades)).toBeCloseTo(0.797, 3);
  });

  it("counts only the first k and is 0 when nothing can be relevant", async () => {
    // @ts-expect-error challenge
    const { ndcgAt } = await import("./retrieval-you-can-measure.js");
    expect(ndcgAt(1, ["other", "best"], grades)).toBe(0);
    expect(ndcgAt(3, ["other"], {})).toBe(0);
  });
});
