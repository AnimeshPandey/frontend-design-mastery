import { describe, expect, it } from "vitest";

const cell = (col: number, row: number, absCol = false, absRow = false) => ({ kind: "cell", col, row, absCol, absRow });

describe("Challenge 1 — find the references in a formula", () => {
  it("reads A1 references with absolute markers, and ranges", async () => {
    // @ts-expect-error challenge
    const { parseRefs } = await import("./formula-engines-and-incremental-recalculation.js");
    expect(parseRefs("=A1+$B$2*C$3")).toEqual([cell(0, 0), cell(1, 1, true, true), cell(2, 2, false, true)]);
    expect(parseRefs("=SUM(A1:A10)+LOG10(B2)")).toEqual([{ kind: "range", from: cell(0, 0), to: cell(0, 9) }, cell(1, 1)]);
  });

  it("skips text in quotes, function names, numbers in exponent form and impossible rows", async () => {
    // @ts-expect-error challenge
    const { parseRefs } = await import("./formula-engines-and-incremental-recalculation.js");
    expect(parseRefs('=IF(A1="B2", AA10, "say ""C3""")')).toEqual([cell(0, 0), cell(26, 9)]);
    expect(parseRefs("=sum($a$1:b2)*1E5+TRUE+XFD1048576")).toEqual([{ kind: "range", from: cell(0, 0, true, true), to: cell(1, 1) }, cell(16383, 1048575)]);
    expect(parseRefs("=A0+B+LOG10(2)")).toEqual([]);
  });
});

describe("Challenge 2 — the cells to recalculate, in order", () => {
  const graph = { C1: ["A1", "B1"], D1: ["C1"], E1: ["C1", "D1"], F1: ["A2"], C2: ["A1"], B3: ["C2", "E1"] };

  it("orders affected cells after their inputs, earlier rows then earlier columns first", async () => {
    // @ts-expect-error challenge
    const { recalcOrder } = await import("./formula-engines-and-incremental-recalculation.js");
    expect(recalcOrder(graph, ["A1"])).toEqual({ ok: true, order: ["C1", "D1", "E1", "C2", "B3"] });
    expect(recalcOrder(graph, ["A1", "A2"])).toEqual({ ok: true, order: ["C1", "D1", "E1", "F1", "C2", "B3"] });
    expect(recalcOrder(graph, ["C1"])).toEqual({ ok: true, order: ["C1", "D1", "E1", "B3"] });
    expect(recalcOrder(graph, ["Z99"])).toEqual({ ok: true, order: [] });
  });

  it("reports a cycle among the affected cells, and ignores one elsewhere", async () => {
    // @ts-expect-error challenge
    const { recalcOrder } = await import("./formula-engines-and-incremental-recalculation.js");
    const looped = { A1: ["C1"], B1: ["A1"], C1: ["B1"], D1: ["Z9"], E1: ["E1"] };
    const r = recalcOrder(looped, ["A1"]);
    expect(r.ok).toBe(false);
    expect(r.cycle).toHaveLength(4);
    expect(r.cycle[0]).toBe(r.cycle.at(-1));
    for (let i = 1; i < r.cycle.length; i++) expect(looped[r.cycle[i] as keyof typeof looped]).toContain(r.cycle[i - 1]);
    expect(recalcOrder(looped, ["Z9"])).toEqual({ ok: true, order: ["D1"] });
    expect(recalcOrder(looped, ["E1"])).toEqual({ ok: false, cycle: ["E1", "E1"] });
  });
});
