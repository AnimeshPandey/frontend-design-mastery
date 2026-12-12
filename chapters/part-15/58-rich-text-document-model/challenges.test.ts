import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { applyStep, checkInvariants, docText, mapThrough, randomStep, sampleDoc, type StepMap } from "./rich-text-document-model.js";

describe("Challenge 1 — mapping that reports deletions, and inverted maps", () => {
  it("says when a position's content was deleted and maps back through inverted maps", async () => {
    // @ts-expect-error challenge
    const { mapResult, invertMap } = await import("./rich-text-document-model.js");
    const maps: StepMap[] = [
      { pos: 2, deleted: 3, inserted: 0 },
      { pos: 0, deleted: 0, inserted: 2 },
    ];
    expect(mapResult(maps, 3)).toEqual({ pos: 4, deleted: true });
    expect(mapResult(maps, 6)).toEqual({ pos: 5, deleted: false });
    expect(mapResult(maps, 2, -1)).toEqual({ pos: 4, deleted: false });
    expect(mapResult(maps, 5, 1)).toEqual({ pos: 4, deleted: false });
    expect(mapResult(maps, 2, 1)).toEqual({ pos: 4, deleted: true });
    expect(mapResult(maps, 5, -1)).toEqual({ pos: 4, deleted: true });

    for (let seed = 0; seed < 50; seed++) {
      const rng = mulberry32(seed);
      let doc = sampleDoc();
      const done: StepMap[] = [];
      for (let i = 0; i < 20; i++) {
        const r = applyStep(doc, randomStep(rng, doc));
        done.push(r.map);
        doc = r.doc;
      }
      for (let p = 0; p <= 10; p++) {
        const fwd = mapResult(done, p, 1);
        expect(fwd.pos).toBe(mapThrough(done, p, 1));
        if (fwd.deleted) continue;
        const back = [...done].reverse().map(invertMap);
        expect(mapThrough(back, fwd.pos, 1)).toBe(p);
      }
    }
  });
});

describe("Challenge 2 — paste coercion to the schema", () => {
  it("turns arbitrary pasted HTML-like trees into valid blocks and runs", async () => {
    // @ts-expect-error challenge
    const { coercePaste } = await import("./rich-text-document-model.js");
    const t = (text: string) => ({ tag: "#text", text });
    const doc = coercePaste([
      { tag: "h2", children: [t("Title")] },
      {
        tag: "div",
        children: [
          t("Hello "),
          { tag: "strong", children: [t("bold"), { tag: "em", children: [t(" both")] }] },
          { tag: "span", children: [t(" plain")] },
          { tag: "script", children: [t("alert(1)")] },
        ],
      },
      { tag: "ul", children: [{ tag: "li", children: [t("one")] }, { tag: "li", children: [{ tag: "b", children: [t("two")] }, { tag: "b", children: [t("!")] }] }] },
      { tag: "p", children: [] },
      t("loose"),
    ]);
    expect(doc).toEqual([
      { type: "heading", runs: [{ text: "Title", marks: [] }] },
      {
        type: "paragraph",
        runs: [
          { text: "Hello ", marks: [] },
          { text: "bold", marks: ["bold"] },
          { text: " both", marks: ["bold", "italic"] },
          { text: " plain", marks: [] },
        ],
      },
      { type: "paragraph", runs: [{ text: "one", marks: [] }] },
      { type: "paragraph", runs: [{ text: "two!", marks: ["bold"] }] },
      { type: "paragraph", runs: [{ text: "loose", marks: [] }] },
    ]);
    expect(checkInvariants(doc)).toEqual([]);

    const nested = coercePaste([{ tag: "div", children: [t("a"), { tag: "p", children: [{ tag: "code", children: [t("b")] }] }, t("c")] }]);
    expect(docText(nested)).toBe("a\nb\nc");
    expect(nested[1].runs).toEqual([{ text: "b", marks: ["code"] }]);
    expect(coercePaste([{ tag: "style", children: [t("p{}")] }])).toEqual([{ type: "paragraph", runs: [] }]);
  });
});
