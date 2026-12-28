import { describe, expect, it } from "vitest";
import { parseAmount, parseDate, reconcile, verifiedImport, type Customer, type SourceRow } from "./migration-you-can-prove.js";

const row = (id: string, amount = "10", date = "01/02/2026"): SourceRow => ({ id, email: ` ${id.toUpperCase()}@X.test `, amount, date });

describe("strict parsing", () => {
  it("reads money as whole cents", () => {
    expect(parseAmount("1,200.50")).toBe(120_050);
    expect(parseAmount("0.1")).toBe(10);
    expect(parseAmount("-45")).toBe(-4500);
    expect(parseAmount("1,234,567.89")).toBe(123_456_789);
  });

  it("refuses what it cannot be sure of", () => {
    for (const text of ["", "  ", "12abc", "1.200,50", "1,20", "12.345", "1e3", "$5", "NaN", "0,500", "0,001", "90071992547409.93", "9".repeat(400)]) expect(parseAmount(text), text).toBeNull();
  });

  it("reads dates in the declared order and refuses impossible ones", () => {
    expect(parseDate("03/04/2026", "DMY")).toBe("2026-04-03");
    expect(parseDate("03/04/2026", "MDY")).toBe("2026-03-04");
    expect(parseDate("29/02/2028", "DMY")).toBe("2028-02-29");
    for (const text of ["29/02/2026", "31/04/2026", "15/13/2026", "01/01/0026", "2026-04-03", ""]) expect(parseDate(text, "DMY"), text).toBeNull();
  });
});

describe("verified import", () => {
  it("can run twice and keeps one row for each source id", () => {
    const store = new Map<string, Customer>();
    verifiedImport([row("a"), row("b")], store, "DMY");
    verifiedImport([row("a", "20"), row("b")], store, "DMY");
    expect(store.size).toBe(2);
    expect(store.get("a")).toEqual({ sourceId: "a", email: "a@x.test", cents: 2000, joined: "2026-02-01" });
  });

  it("keeps the first of two rows with one id and reports the other", () => {
    const store = new Map<string, Customer>();
    const rejected = verifiedImport([row("a", "10"), row("a", "99")], store, "DMY");
    expect(rejected).toEqual([{ id: "a", reason: "duplicate id", cents: 9900, row: row("a", "99") }]);
    expect(store.get("a")!.cents).toBe(1000);
  });

  it("rejects a row with no id", () => {
    const store = new Map<string, Customer>();
    expect(verifiedImport([row(" ")], store, "DMY").map((r) => r.reason)).toEqual(["no id"]);
    expect(store.size).toBe(0);
  });

  it("property: every row is loaded or rejected, and the money adds up", () => {
    let seed = 4;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 500; round++) {
      let cents = 0;
      const rows = Array.from({ length: random(8) }, (_, i) => {
        const value = random(5) === 0 ? null : random(1_000_000);
        cents += value ?? 0;
        return row(`r${i}`, value === null ? "n/a" : (value / 100).toFixed(2), random(4) === 0 ? "31/02/2026" : "05/06/2026");
      });
      const store = new Map<string, Customer>();
      const rejected = verifiedImport(rows, store, "DMY");
      expect(reconcile({ rows: rows.length, cents }, [...store.values()], rejected)).toEqual({ missingRows: 0, missingCents: 0 });
    }
  });

  it("reports what a dropped row leaves unexplained", () => {
    const store = new Map<string, Customer>();
    const rejected = verifiedImport([row("a", "10")], store, "DMY");
    expect(reconcile({ rows: 2, cents: 3500 }, [...store.values()], rejected)).toEqual({ missingRows: 1, missingCents: 2500 });
  });
});
