import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  NORMALIZE_SCOPES,
  applyStep,
  checkInvariants,
  docText,
  mapPos,
  mapThrough,
  normalizeScope,
  randomStep,
  runSelection,
  sampleDoc,
  type Doc,
  type Step,
} from "./rich-text-document-model.js";

const plain = (text: string, step: Step): string => {
  const clamp = (p: number) => Math.max(0, Math.min(text.length, p));
  if (step.type === "insert") return text.slice(0, clamp(step.pos)) + step.text + text.slice(clamp(step.pos));
  if (step.type === "split") return text.slice(0, clamp(step.pos)) + "\n" + text.slice(clamp(step.pos));
  if (step.type === "delete") return text.slice(0, clamp(step.from)) + text.slice(clamp(step.to));
  return text;
};

describe("steps", () => {
  it("bolding next to bold text merges into one run", () => {
    const doc = applyStep(sampleDoc(), { type: "mark", from: 29, to: 32, mark: "bold", on: true }).doc;
    expect(doc[1]!.runs).toEqual([
      { text: "Ship the ", marks: [] },
      { text: "editor on", marks: ["bold"] },
      { text: " Friday", marks: [] },
    ]);
  });

  it("a delete across a block boundary joins the blocks and keeps the first block's type", () => {
    const doc = applyStep(sampleDoc(), { type: "delete", from: 8, to: 23 }).doc;
    expect(docText(doc)).toBe("Release editor on Friday\nThen fix the paste bugs");
    expect(doc[0]!.type).toBe("heading");
    expect(checkInvariants(doc)).toEqual([]);
  });

  it("the naive model leaves an empty run where a split lands on a run edge", () => {
    const doc = applyStep(sampleDoc(), { type: "split", pos: 23 }, false).doc;
    expect(checkInvariants(doc)).toContain("block 2: empty text run");
  });

  it("the invariant check rejects marks out of schema order", () => {
    const bad: Doc = [{ type: "paragraph", runs: [{ text: "x", marks: ["italic", "bold"] }] }];
    expect(checkInvariants(bad)).toEqual(["block 0: marks not in schema order"]);
  });
});

describe("position mapping", () => {
  it("assoc decides which side of an insertion a position sticks to", () => {
    const m = { pos: 4, deleted: 0, inserted: 3 };
    expect([mapPos(m, 4, -1), mapPos(m, 4, 1), mapPos(m, 2), mapPos(m, 6)]).toEqual([4, 7, 2, 9]);
  });

  it("positions inside a deleted range collapse to its start", () => {
    const m = { pos: 2, deleted: 5, inserted: 0 };
    expect([mapPos(m, 4), mapPos(m, 7), mapPos(m, 9)]).toEqual([2, 2, 4]);
    expect(mapThrough([m, { pos: 0, deleted: 0, inserted: 2 }], 9)).toBe(6);
  });

  it("property: the document text always matches a plain-string model and every state is valid", () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      let doc = sampleDoc();
      let text = docText(doc);
      for (let i = 0; i < 40; i++) {
        const step = randomStep(rng, doc);
        doc = applyStep(doc, step).doc;
        text = plain(text, step);
        if (docText(doc) !== text || checkInvariants(doc).length) throw new Error(`seed ${seed} step ${i} broke the model`);
      }
    }
  });

  it("property: a mapped selection keeps covering the same text", () => {
    for (let seed = 0; seed < 200; seed++) {
      if (!runSelection(mulberry32(seed), 60).mapped) throw new Error(`seed ${seed} lost the selection`);
    }
  });
});

describe("normalizeScope", () => {
  it("counts the runs each scope checks and the states it leaves invalid", () => {
    const start: Doc = [
      { type: "paragraph", runs: [{ text: "ab", marks: [] }] },
      { type: "paragraph", runs: [{ text: "cd", marks: ["bold"] }] },
    ];
    const steps: Step[] = [
      { type: "insert", pos: 2, text: "x", marks: [] },
      { type: "mark", from: 4, to: 5, mark: "bold", on: true },
      { type: "split", pos: 1 },
    ];
    expect(NORMALIZE_SCOPES.map((s) => normalizeScope(start, steps, s, 2))).toEqual([
      { checkedPerStep: 0, broken: 3, runs: 7 },
      { checkedPerStep: 3.7, broken: 0, runs: 3 },
      { checkedPerStep: 2.7, broken: 0, runs: 3 },
      { checkedPerStep: 2, broken: 1, runs: 3 },
    ]);
  });
});
