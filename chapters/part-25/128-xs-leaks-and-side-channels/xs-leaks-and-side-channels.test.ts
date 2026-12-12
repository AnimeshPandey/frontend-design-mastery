import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DAYS_TO_NOTICE, DEFENSES, ROLLOUT, SEARCH, blocks, breaks, defend, endpoints, extract, legit, probes, rollout, search, victims } from "./xs-leaks-and-side-channels.js";

describe("xs-leaks and side channels", () => {
  it("knows which defense stops which technique and what it breaks", () => {
    const kinds = ["subresource", "iframe", "window", "navigation"] as const;
    expect(DEFENSES.map((d) => kinds.filter((k) => blocks(d, k)))).toEqual([
      [],
      ["subresource", "iframe"],
      ["subresource"],
      ["subresource", "iframe", "window"],
      ["subresource", "iframe", "window"],
      ["subresource", "iframe", "window", "navigation"],
    ]);
    const flows = ["partner embed", "public image", "payment popup", "email link"] as const;
    expect(DEFENSES.map((d) => flows.filter((l) => breaks(d, l)))).toEqual([[], ["partner embed"], ["public image"], ["payment popup"], [], []]);
    const sure = [{ technique: 3, roll: 0 }];
    expect(DEFENSES.map((d) => defend(sure, [], d).leaked)).toEqual([1_000, 1_000, 1_000, 0, 0, 0]);
  });

  it("counts probes until the first yes for each digit", () => {
    const order = Array.from({ length: 6 }, () => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const v = { dwell: 10, code: [0, 1, 2, 3, 4, 5], order };
    const exact = { how: "exact", ms: 100, parallel: 1, error: 0, repeats: 1 };
    expect(extract(v, exact, mulberry32(1))).toEqual({ done: true, correct: true, seconds: 2.1 });
    expect(extract({ ...v, dwell: 2 }, exact, mulberry32(1)).done).toBe(false);
    expect(extract(v, SEARCH[3], mulberry32(1))).toEqual({ done: false, correct: false, seconds: 0 });
  });

  it("trades broken legitimate traffic against endpoints left open", () => {
    const base = { rare: false, probed: false, seenRare: false, mislabelled: false };
    const es = [
      { ...base, sensitive: false, legitCross: true, rare: true },
      { ...base, sensitive: true, legitCross: false, probed: true },
      { ...base, sensitive: true, legitCross: true, mislabelled: true },
    ];
    expect(ROLLOUT.map((r) => rollout(es, r))).toEqual([
      { brokenDays: DAYS_TO_NOTICE.rare + DAYS_TO_NOTICE.frequent, exposed: 0 },
      { brokenDays: DAYS_TO_NOTICE.rare, exposed: 2 },
      { brokenDays: DAYS_TO_NOTICE.frequent, exposed: 0 },
      { brokenDays: 0, exposed: 2 },
    ]);
  });

  it("property: the full set of defenses leaks nothing and breaks nothing, and uniform responses steal fewer codes", () => {
    for (let seed = 0; seed < 4; seed++) {
      const ps = probes(mulberry32(seed), 5_000);
      const ls = legit(mulberry32(seed + 1), 1_000);
      const de = DEFENSES.map((d) => defend(ps, ls, d));
      for (const r of de) expect(r.leaked).toBeLessThanOrEqual(de[0]!.leaked);
      expect(de.at(-1)).toMatchObject({ leaked: 0, broken: 0 });
      const vs = victims(mulberry32(seed + 2), 200);
      const se = SEARCH.map((s) => search(vs, s, mulberry32(seed + 3)).stolen);
      expect(se[2]!).toBeLessThan(se[0]!);
      expect(se[3]).toBe(0);
      expect(rollout(endpoints(mulberry32(seed + 4), 200), ROLLOUT[2]).exposed).toBe(0);
    }
  });
});
