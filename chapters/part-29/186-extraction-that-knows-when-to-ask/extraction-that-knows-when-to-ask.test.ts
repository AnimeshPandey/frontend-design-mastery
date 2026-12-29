import { describe, expect, it } from "vitest";
import { POLICIES, audit, decide, differences, documents, read, recordProblems, run, shapeProblems, sumProblems, upperBound, type Checks, type Doc, type Invoice } from "./extraction-that-knows-when-to-ask.js";

const docs = documents();
const policy = (name: string): Checks => POLICIES.find(([n]) => n === name)![1];
const reply = (doc: Doc, attempt: number) => JSON.parse(read(doc, attempt)) as Invoice;

describe("extraction that knows when to ask", () => {
  it("raises no alarm on what the paper says (property over every document)", () => {
    for (const { truth, received, orderCents } of docs) {
      expect([...shapeProblems(truth), ...sumProblems(truth, received), ...recordProblems(truth, orderCents)]).toEqual([]);
    }
  });

  it("gets valid JSON and the same mistakes on every run (property)", () => {
    for (const doc of docs) {
      for (const attempt of [0, 1]) expect(reply(doc, attempt).lines.length).toBeGreaterThan(0);
      expect(read(doc, 0)).toBe(read(doc, 0));
    }
  });

  it("never lets a new wrong row through by adding a check (property)", () => {
    const wrong = POLICIES.map(([, checks]) => new Set(run(docs, checks).wrong.map(({ doc }) => doc.id)));
    for (const [i, [, fewer]] of POLICIES.entries()) {
      for (const [j, [, more]] of POLICIES.entries()) {
        if (!Object.keys(fewer).every((key) => key in more)) continue;
        for (const id of wrong[j]!) expect(wrong[i]!.has(id)).toBe(true);
      }
    }
  });

  it("gets more from the customer's records than from a second read, with no extra calls", () => {
    const records = run(docs, policy("or the customer's records"));
    const twice = run(docs, policy("and a second read"));
    expect(records.wrong.length).toBeLessThan(twice.wrong.length);
    expect(records.reads).toBe(docs.length);
    expect(twice.reads).toBeGreaterThan(docs.length);
  });

  it("needs the second read for a misread invoice number", () => {
    const doc = docs.find((d) => reply(d, 0).number !== d.truth.number && differences(reply(d, 1), d.truth).length === 0 && decide(d, policy("or the customer's records")).row)!;
    expect(doc).toBeDefined();
    expect(decide(doc, policy("records and a second read")).why).toEqual(["two reads disagree on number"]);
  });

  it("lets only the purchase order catch a smudge", () => {
    const smudged = docs.filter((d) => d.smudged && differences(reply(d, 0), reply(d, 1)).length === 0);
    const withOrder = smudged.find((d) => d.orderCents !== null)!;
    const without = smudged.find((d) => d.orderCents === null && decide(d, policy("records and a second read")).row)!;
    expect(decide(withOrder, policy("or the customer's records")).why).toContain("the total differs from the purchase order");
    expect(differences(without.truth, decide(without, policy("records and a second read")).row!)).toContain("totalCents");
  });

  it("can post a swapped day and month past every check", () => {
    const { wrong } = run(docs, policy("records and a second read"));
    expect(wrong.some(({ doc, row }) => row.date !== doc.truth.date)).toBe(true);
  });

  it("turns a sample into a bound and not a rate", () => {
    expect(upperBound(0, 0)).toBe(1);
    expect(upperBound(0, 300)).toBeCloseTo(0.01264, 4);
    expect(upperBound(3, 300)).toBeGreaterThan(upperBound(0, 300));
    const checks = policy("records and a second read");
    const { accepted, wrong } = run(docs, checks);
    const { sampled, errors, bound } = audit(docs, checks, 2);
    expect(sampled).toBe(Math.ceil(accepted.length / 2));
    expect(bound).toBeGreaterThan(errors / sampled);
    expect(bound).toBeGreaterThan(wrong.length / accepted.length);
  });
});
