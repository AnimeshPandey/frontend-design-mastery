import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const m = {
  options: ["SPA", "SSR", "islands", "RSC"],
  criteria: ["performance", "familiarity", "SEO", "interactivity", "cost"],
  scores: [
    [2, 5, 2, 5, 5],
    [3, 4, 5, 4, 3],
    [5, 2, 5, 3, 4],
    [4, 2, 5, 4, 3],
  ],
};
const w = [0.3, 0.25, 0.15, 0.15, 0.15];

describe("Challenge 1 — Monte Carlo rank stability", () => {
  it("reports how often each option wins when the weights wobble", async () => {
    // @ts-expect-error challenge
    const { rankStability } = await import("./decision-frameworks-and-adrs.js");
    expect(rankStability(m, w, { samples: 500, spread: 0 }, mulberry32(1))).toEqual({ SPA: 0, SSR: 0, islands: 1, RSC: 0 });
    const wobble = rankStability(m, w, { samples: 2_000, spread: 0.1 }, mulberry32(2));
    expect(Object.values(wobble).reduce((a: number, b) => a + (b as number), 0)).toBeCloseTo(1, 9);
    expect(wobble.islands).toBeGreaterThan(0.25);
    expect(wobble.islands).toBeLessThan(0.95);
    expect(wobble.SSR + wobble.SPA).toBeGreaterThan(0.05);
    expect(rankStability(m, w, { samples: 2_000, spread: 0.1 }, mulberry32(2))).toEqual(wobble);
    const dominant = { ...m, scores: [[5, 5, 5, 5, 5], [1, 1, 1, 1, 1], [2, 2, 2, 2, 2], [3, 3, 3, 3, 3]] };
    expect(rankStability(dominant, w, { samples: 300, spread: 0.5 }, mulberry32(3))).toEqual({ SPA: 1, SSR: 0, islands: 0, RSC: 0 });
  });
});

const ADR = `# ADR 0007: Render product pages as static HTML with islands

- **Status:** accepted
- **Date:** 2026-11-02
- **Deciders:** web platform team
- **Consulted:** checkout, search

## Context

Product pages hydrate 410 KB of JavaScript; LCP p75 is 3.4 s against a 2.5 s target.

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Static pages + islands | 6 weeks | LCP 2.1 s | medium | one-way |
| Keep current | 0 | LCP 3.4 s | low | two-way |

## Decision

Static pages with islands, trading client-side navigation for less JavaScript.

## Consequences

- Easier: content pages ship 106 KB.
- Harder: shared state between widgets needs a store.

## Fitness function

Route JavaScript budget of 170 KB checked on every pull request.

## Revisit when

Product pages need client-side navigation between variants.
`;

describe("Challenge 2 — ADR linter", () => {
  it("checks status, date, sections, options, numbers and the revisit trigger", async () => {
    // @ts-expect-error challenge
    const { lintAdr } = await import("./decision-frameworks-and-adrs.js");
    expect(lintAdr(ADR)).toEqual([]);
    expect(lintAdr(ADR.replace("accepted", "maybe").replace("2026-11-02", "2026-02-30"))).toEqual(["status", "date"]);
    expect(lintAdr(ADR.replace("accepted", "superseded by ADR 0009"))).toEqual([]);
    expect(lintAdr(ADR.replace("accepted", "superseded by ADR 9"))).toEqual(["status"]);
    expect(lintAdr(ADR.replace("2026-11-02", "2024-02-29"))).toEqual([]);
    expect(lintAdr(ADR.replace("2026-11-02", "2026-02-29"))).toEqual(["date"]);
    expect(lintAdr(ADR.replace("## Fitness function", "## Metrics"))).toEqual(["section: Fitness function"]);
    expect(lintAdr(ADR.replace("| Keep current | 0 | LCP 3.4 s | low | two-way |\n", ""))).toEqual(["options: fewer than two", "options: no keep-current option"]);
    expect(lintAdr(ADR.replace("Product pages hydrate 410 KB of JavaScript; LCP p75 is 3.4 s against a 2.5 s target.", "Product pages are slow."))).toEqual(["context: no numbers"]);
    expect(lintAdr(ADR.replace("Product pages need client-side navigation between variants.\n", ""))).toEqual(["revisit: empty"]);
  });
});
