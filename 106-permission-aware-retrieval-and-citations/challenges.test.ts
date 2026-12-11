import { describe, expect, it } from "vitest";

const index = (pages: string[][]) => {
  const calls: number[] = [];
  return { calls, fetchPage: (n: number) => (calls.push(n), pages[n] ?? []) };
};
const checker = (allowed: string[]) => {
  const batches: string[][] = [];
  return { batches, checkBatch: (ids: string[]) => (batches.push(ids), ids.map((id) => allowed.includes(id))) };
};

describe("Challenge 1 — fill the top k with documents the user may open", () => {
  it("fetches pages until k are allowed, checking each page in one batch", async () => {
    // @ts-expect-error challenge
    const { permittedTopK } = await import("./permission-aware-retrieval-and-citations.js");
    const ix = index([["a", "b", "c"], ["d", "e", "f"], ["g"]]);
    const ch = checker(["b", "d", "e", "g"]);
    expect(permittedTopK(ix.fetchPage, ch.checkBatch, 3)).toEqual({ ids: ["b", "d", "e"], pages: 2, checks: 2, complete: true });
    expect(ix.calls).toEqual([0, 1]);
    expect(ch.batches).toEqual([["a", "b", "c"], ["d", "e", "f"]]);
  });

  it("is complete when results run out, and incomplete when it stops at the page limit", async () => {
    // @ts-expect-error challenge
    const { permittedTopK } = await import("./permission-aware-retrieval-and-citations.js");
    const pages = [["a", "b", "c"], ["d", "e", "f"], ["g"]];
    const allowed = ["b", "d", "e", "g"];
    expect(permittedTopK(index(pages).fetchPage, checker(allowed).checkBatch, 5)).toEqual({ ids: ["b", "d", "e", "g"], pages: 4, checks: 3, complete: true });
    expect(permittedTopK(index(pages).fetchPage, checker(allowed).checkBatch, 5, { maxPages: 2 })).toEqual({ ids: ["b", "d", "e"], pages: 2, checks: 2, complete: false });
    expect(permittedTopK(index(pages).fetchPage, checker([]).checkBatch, 2, { maxPages: 10 })).toEqual({ ids: [], pages: 4, checks: 3, complete: true });
  });

  it("never checks or returns a document twice when pages overlap", async () => {
    // @ts-expect-error challenge
    const { permittedTopK } = await import("./permission-aware-retrieval-and-citations.js");
    const ix = index([["a", "b"], ["b", "a"], ["b", "c"]]);
    const ch = checker(["b", "c"]);
    expect(permittedTopK(ix.fetchPage, ch.checkBatch, 2)).toEqual({ ids: ["b", "c"], pages: 3, checks: 2, complete: true });
    expect(ch.batches).toEqual([["a", "b"], ["c"]]);
  });
});

const sources = {
  q3: "Q3 revenue grew 12.5% to $4,200,000 — driven by renewals in the EMEA region.",
  churn: "Logo churn fell to 3% after the pricing change.",
};

describe("Challenge 2 — verify that each cited quote supports its sentence", () => {
  it("accepts quotes that match after normalising, with every number in the sentence covered", async () => {
    // @ts-expect-error challenge
    const { verifyCitations } = await import("./permission-aware-retrieval-and-citations.js");
    const r = verifyCitations(
      [
        { text: "Revenue grew 12.5% in Q3.", citations: [{ source: "q3", quote: "Q3 REVENUE grew  12.5%" }] },
        { text: "It reached $4,200,000, mostly from EMEA renewals.", citations: [{ source: "q3", quote: "to $4200000 - driven by renewals" }] },
        { text: "Churn fell to 3%.", citations: [{ source: "churn", quote: "churn fell to 3%" }] },
      ],
      sources,
    );
    expect(r).toEqual([
      { sentence: 0, supported: true, problems: [] },
      { sentence: 1, supported: true, problems: [] },
      { sentence: 2, supported: true, problems: [] },
    ]);
  });

  it("reports missing sources, quotes not in their source, uncovered numbers and uncited sentences", async () => {
    // @ts-expect-error challenge
    const { verifyCitations } = await import("./permission-aware-retrieval-and-citations.js");
    const r = verifyCitations(
      [
        { text: "Revenue grew 14% in Q3.", citations: [{ source: "q3", quote: "revenue grew 12.5%" }] },
        { text: "Churn fell to 3%.", citations: [{ source: "q3", quote: "churn fell to 3%" }, { source: "board", quote: "churn" }] },
        { text: "Churn fell to 3% after the pricing change.", citations: [{ source: "board", quote: "pricing" }, { source: "churn", quote: "fell to 3% after the pricing change" }] },
        { text: "Renewals drove most of the growth.", citations: [] },
      ],
      sources,
    );
    expect(r).toEqual([
      { sentence: 0, supported: false, problems: ["number 14% is in no quote"] },
      { sentence: 1, supported: false, problems: ['quote not in "q3"', 'missing source "board"', "number 3% is in no quote"] },
      { sentence: 2, supported: true, problems: ['missing source "board"'] },
      { sentence: 3, supported: false, problems: ["no citation"] },
    ]);
  });
});
