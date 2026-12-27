import { describe, expect, it } from "vitest";
import { DOCS, PIPELINES, QUESTIONS, bySection, evaluate, fixedSize, fuse, keyword, meaning, rankOfAnswer, terms } from "./retrieval-you-can-measure.js";

describe("retrieval you can measure", () => {
  it("has every answer whole in one section chunk", () => {
    const chunks = bySection(DOCS);
    for (const q of QUESTIONS) expect(chunks.filter((c) => c.text.includes(q.fact)), q.q).toHaveLength(1);
  });

  it("keeps every word when cutting by size", () => {
    const words = fixedSize(30)(DOCS).flatMap((c) => c.text.split(" "));
    const whole = fixedSize(100_000)(DOCS).flatMap((c) => c.text.split(" "));
    expect(words).toEqual(whole);
    expect(Math.max(...fixedSize(30)(DOCS).map((c) => c.text.split(" ").length))).toBe(30);
  });

  it("keeps codes as one word", () => {
    expect(terms("Error PAY-402 means the cards")).toEqual(["error", "pay-402", "mean", "card"]);
  });

  it("finds an exact code by keywords and not by meaning", () => {
    const chunks = bySection(DOCS);
    expect(rankOfAnswer(keyword("PAY-409", chunks), "PAY-409 means")).toBe(1);
    expect(meaning("PAY-409", chunks)).toEqual([]);
  });

  it("finds a reworded question by meaning when keywords fail", () => {
    const chunks = bySection(DOCS);
    const fact = "personal data is erased within 30 days";
    const question = "Is our information wiped once we leave?";
    expect(rankOfAnswer(keyword(question, chunks), fact)).toBe(0);
    expect(rankOfAnswer(meaning(question, chunks), fact)).toBeGreaterThan(0);
  });

  it("fuses by position: a chunk both lists like beats one that only one list puts first", () => {
    const [a, b, c] = ["a", "b", "c"].map((id) => ({ id, text: id }));
    expect(fuse([[a!, b!], [c!, b!]]).map((x) => x.id)[0]).toBe("b");
    expect(fuse([[a!], []]).map((x) => x.id)).toEqual(["a"]);
  });

  it("scores the pipelines the way the chapter says", () => {
    expect(PIPELINES.map((p) => evaluate(p.chunker, p.ranker).found)).toEqual([9, 11, 11, 14, 11]);
  });

  it("finds fewer when only one chunk is kept", () => {
    for (const p of PIPELINES) expect(evaluate(p.chunker, p.ranker, 1).found).toBeLessThanOrEqual(evaluate(p.chunker, p.ranker, 3).found);
  });

  it("property: keeping more chunks never finds fewer answers, and fusing drops nothing", () => {
    for (const p of PIPELINES) {
      const found = [1, 2, 3, 5, 10].map((k) => evaluate(p.chunker, p.ranker, k).found);
      expect(found).toEqual([...found].sort((a, b) => a - b));
    }
    const chunks = bySection(DOCS);
    for (const { q } of QUESTIONS) {
      const lists = [keyword(q, chunks), meaning(q, chunks)];
      expect(new Set(fuse(lists).map((c) => c.id))).toEqual(new Set(lists.flat().map((c) => c.id)));
    }
  });
});
