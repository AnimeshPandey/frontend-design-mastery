import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { K, SYNC, VERIFY, WHERE, answers, corpus, normalise, numbersIn, passes, queries, readable, removals, retrieve, stale, verify, where } from "./permission-aware-retrieval-and-citations.js";

const c = corpus(mulberry32(1));

describe("permission-aware retrieval and citations", () => {
  it("never returns a document the asker cannot open once permissions apply, and filtering in the index fills the top 10", () => {
    for (const q of queries(mulberry32(2), c, 50)) {
      const groups = c.userGroups[q.user]!;
      for (const how of WHERE.slice(1)) expect(retrieve(c, q, how).every((d) => readable(c, groups, d))).toBe(true);
      expect(retrieve(c, q, WHERE[3])).toHaveLength(K);
      expect(retrieve(c, q, WHERE[3]).slice(0, retrieve(c, q, WHERE[1]).length)).toEqual(retrieve(c, q, WHERE[1]));
    }
  });

  it("gives everyone the all-staff group and keeps every document in at least one group", () => {
    expect(c.userGroups.every((g) => g.has(0) && g.size >= 2)).toBe(true);
    expect(c.docGroups.every((g) => g.length >= 1)).toBe(true);
  });

  it("leaks with a stale index only until it syncs, and a live check of what is cited closes the gap", { timeout: 20_000 }, () => {
    const qs = queries(mulberry32(3), c, 3_000);
    const rs = removals(mulberry32(4), c, 120);
    const [slow, feed, live] = SYNC.map((s) => stale(c, qs, rs, s));
    expect(slow!.leaksPer10k).toBeGreaterThan(feed!.leaksPer10k);
    expect(live!.leaksPer10k).toBe(0);
    expect(stale(c, qs, [], SYNC[0]).leaksPer10k).toBe(0);
  });

  it("normalises case, spacing and curly quotes, and reads numbers with decimals and percentages", () => {
    expect(normalise("  Revenue’s   GREW\n 12% ")).toBe("revenue's grew 12%");
    expect(numbersIn("grew 12.5% to 340 in Q3")).toEqual(["12.5%", "340"]);
    const a = { sources: ["margin rose 41% this quarter"], sentences: [] };
    const s = (text: string, quote: string, source = 0) => ({ text, citations: [{ source, quote }], supported: true });
    expect(passes(a, s("Margin rose 41%.", "MARGIN  rose 41%"), VERIFY[3])).toBe(true);
    expect(passes(a, s("Margin rose 42%.", "margin rose 41%"), VERIFY[3])).toBe(false);
    expect(passes(a, s("Margin rose 41%.", "margin rose 41%", 3), VERIFY[1])).toBe(false);
  });

  it("property: each stricter citation check misses no more unsupported sentences, and only paraphrases trip the last one", { timeout: 20_000 }, () => {
    for (let seed = 0; seed < 4; seed++) {
      const as = answers(mulberry32(seed), 200);
      const r = VERIFY.map((v) => verify(as, v));
      for (let i = 1; i < r.length; i++) expect(r[i]!.missedPer1000).toBeLessThanOrEqual(r[i - 1]!.missedPer1000);
      expect(r[3]!.missedPer1000).toBe(0);
      expect(r[3]!.falseAlarmsPer1000).toBeLessThan(r[2]!.falseAlarmsPer1000);
      const w = WHERE.map((h) => where(c, queries(mulberry32(seed + 9), c, 100), h));
      expect(w[3]!.recall).toBeGreaterThanOrEqual(w[2]!.recall);
      expect(w[2]!.recall).toBeGreaterThanOrEqual(w[1]!.recall);
    }
  });
});
