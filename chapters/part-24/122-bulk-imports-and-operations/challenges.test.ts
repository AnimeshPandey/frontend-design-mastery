import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const FIELDS = [
  { name: "email", aliases: ["e-mail", "email address"], required: true, type: "email" },
  { name: "name", label: "Full name", required: true },
  { name: "seats", type: "number" },
  { name: "start", label: "Start date", type: "date" },
];
const CSV = [
  "﻿E-mail,Full name,Seats,Start date,Notes",
  'ana@corp.example,Ana Ruiz,5,2026-01-15,"Prefers ""Ana""',
  'not Anna"',
  "bo@corp,Bo,ten,2026-02-30,",
  "",
  'cy@corp.example,"Cy, Jr.",,2024-02-29,ok',
  "dee@corp.example,Dee,3",
].join("\r\n") + "\r\n";

describe("Challenge 1: preview a CSV import before writing anything", () => {
  it("maps columns, keeps valid rows and reports every error with the line it starts on", async () => {
    // @ts-expect-error challenge
    const { previewImport } = await import("./bulk-imports-and-operations.js");
    expect(previewImport(CSV, FIELDS)).toEqual({
      mapping: { email: 0, name: 1, seats: 2, start: 3 },
      unmapped: ["Notes"],
      rows: [
        { line: 2, values: { email: "ana@corp.example", name: "Ana Ruiz", seats: "5", start: "2026-01-15" } },
        { line: 6, values: { email: "cy@corp.example", name: "Cy, Jr.", seats: "", start: "2024-02-29" } },
      ],
      errors: [
        { line: 4, field: "email", message: "not an email" },
        { line: 4, field: "seats", message: "not a number" },
        { line: 4, field: "start", message: "not a date" },
        { line: 7, field: null, message: "expected 5 columns, got 3" },
      ],
    });
  });

  it("keeps quotes and line breaks inside quoted values, with LF or CRLF", async () => {
    // @ts-expect-error challenge
    const { previewImport } = await import("./bulk-imports-and-operations.js");
    const r = previewImport('note,other\n"a ""b""\nc",x\nplain,"y"\n', [{ name: "note" }]);
    expect(r.rows).toEqual([
      { line: 2, values: { note: 'a "b"\nc' } },
      { line: 4, values: { note: "plain" } },
    ]);
    expect(r.unmapped).toEqual(["other"]);
  });

  it("reports missing required columns, duplicate headers and an unterminated quote", async () => {
    // @ts-expect-error challenge
    const { previewImport } = await import("./bulk-imports-and-operations.js");
    const missing = previewImport("Email,email address\na@b.co,x@y.co\n", [{ name: "email", aliases: ["email address"] }, { name: "plan", required: true }]);
    expect(missing.mapping).toEqual({ email: 0 });
    expect(missing.unmapped).toEqual(["email address"]);
    expect(missing.errors).toEqual([{ line: 1, field: "plan", message: "missing column" }]);
    expect(missing.rows).toEqual([{ line: 2, values: { email: "a@b.co" } }]);
    const open = previewImport('email\nok@b.co\n"ana@x.io\nmore\n', [{ name: "email" }]);
    expect(open.rows).toEqual([{ line: 2, values: { email: "ok@b.co" } }]);
    expect(open.errors).toEqual([{ line: 3, field: null, message: "unterminated quote" }]);
  });

  it("property: any table written as RFC 4180 CSV reads back with the right lines", async () => {
    // @ts-expect-error challenge
    const { previewImport } = await import("./bulk-imports-and-operations.js");
    const rng = mulberry32(122);
    const alphabet = ["a", "b", ",", '"', "\n", "x"];
    const word = () => "w" + Array.from({ length: rng.int(0, 6) }, () => alphabet[rng.int(0, alphabet.length - 1)]).join("") + "z";
    const quote = (s: string) => (/[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s);
    for (let round = 0; round < 100; round++) {
      const cols = rng.int(1, 4);
      const names = Array.from({ length: cols }, (_, i) => `c${i}`);
      const table = Array.from({ length: rng.int(0, 6) }, () => names.map(() => word()));
      const eol = rng.next() < 0.5 ? "\n" : "\r\n";
      let line = 2;
      const expected = table.map((cells) => {
        const r = { line, values: Object.fromEntries(names.map((n, i) => [n, cells[i]])) };
        line += 1 + cells.join("").split("\n").length - 1;
        return r;
      });
      const text = [names.join(","), ...table.map((cells) => cells.map(quote).join(","))].join(eol) + eol;
      const out = previewImport(text, names.map((name) => ({ name })));
      expect(out.errors).toEqual([]);
      expect(out.rows).toEqual(expected);
    }
  });
});

describe("Challenge 2: plan an undo that never overwrites someone else's edit", () => {
  const log = [
    { id: "c1", before: null, after: { name: "Acme", tier: "gold" } },
    { id: "c2", before: { name: "Globex", tier: "silver" }, after: { name: "Globex", tier: "gold" } },
    { id: "c3", before: { name: "Initech", tier: "bronze" }, after: { name: "Initech", tier: "gold" } },
    { id: "c4", before: null, after: { name: "Hooli", tier: "gold" } },
    { id: "c2", before: { name: "Globex", tier: "gold" }, after: { name: "Globex Inc", tier: "gold" } },
  ];

  it("restores, deletes or skips each row", async () => {
    // @ts-expect-error challenge
    const { planUndo } = await import("./bulk-imports-and-operations.js");
    const current = {
      c1: { tier: "gold", name: "Acme" },
      c2: { name: "Globex Inc", tier: "gold" },
      c3: { name: "Initech", tier: "platinum" },
      c9: { name: "Untouched", tier: "none" },
    };
    expect(planUndo(log, current)).toEqual({
      restore: [{ id: "c2", row: { name: "Globex", tier: "silver" } }],
      delete: ["c1"],
      skipped: [
        { id: "c3", reason: "edited since import" },
        { id: "c4", reason: "deleted since import" },
      ],
    });
  });

  it("compares nested values regardless of key order", async () => {
    // @ts-expect-error challenge
    const { planUndo } = await import("./bulk-imports-and-operations.js");
    const l = [{ id: "a", before: { tags: ["x"], meta: { n: 1 } }, after: { tags: ["x", "y"], meta: { n: 1, m: [2] } } }];
    expect(planUndo(l, { a: { meta: { m: [2], n: 1 }, tags: ["x", "y"] } }).restore).toEqual([{ id: "a", row: { tags: ["x"], meta: { n: 1 } } }]);
    expect(planUndo(l, { a: { meta: { m: [2], n: 1 }, tags: ["y", "x"] } }).skipped).toEqual([{ id: "a", reason: "edited since import" }]);
  });

  it("property: applying the plan brings back every row nobody else touched, and leaves the rest alone", async () => {
    // @ts-expect-error challenge
    const { planUndo } = await import("./bulk-imports-and-operations.js");
    const rng = mulberry32(1220);
    for (let round = 0; round < 200; round++) {
      const ids = Array.from({ length: rng.int(1, 8) }, (_, i) => `r${i}`);
      const original: Record<string, { v: number } | undefined> = Object.fromEntries(ids.map((id) => [id, rng.next() < 0.5 ? { v: rng.int(0, 3) } : undefined]));
      const state = { ...original };
      const l: { id: string; before: { v: number } | null; after: { v: number } }[] = [];
      for (let k = 0; k < rng.int(1, 12); k++) {
        const id = ids[rng.int(0, ids.length - 1)]!;
        const after = { v: rng.int(0, 3) };
        l.push({ id, before: state[id] ?? null, after });
        state[id] = after;
      }
      const touched = new Set<string>();
      for (const id of ids) {
        if (rng.next() < 0.2) {
          touched.add(id);
          if (rng.next() < 0.5) delete state[id];
          else state[id] = { v: 9 };
        }
      }
      const plan = planUndo(l, state);
      const result: Record<string, { v: number } | undefined> = { ...state };
      for (const { id, row } of plan.restore) result[id] = row;
      for (const id of plan.delete) delete result[id];
      for (const id of new Set(l.map((e) => e.id))) {
        if (touched.has(id)) expect(result[id]).toEqual(state[id]);
        else expect(result[id]).toEqual(original[id]);
      }
    }
  });
});
