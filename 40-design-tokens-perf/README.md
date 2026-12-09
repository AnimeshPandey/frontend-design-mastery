# 40 · Design Tokens Perf

> CSS var theme switch vs inline style layouts.

## The problem

Theming 500 components via inline styles forces N layouts; CSS variables need one cascade.

## How it works

![Diagram](../assets/40-design-tokens-perf.svg)

TokenPerfModel: css-vars layoutCount=1; inline layoutCount=N.

## The code

- [`createTokenPerfModel`](design-tokens-perf.ts)

## Run it

```bash
npx tsx 40-design-tokens-perf/demo.ts
npx vitest run 40-design-tokens-perf
```

<!-- demo-output:start -->
```text
SIMULATION: 500 components — CSS vars vs inline theme switch
[1/3] Layout / style writes
strategy       layoutCount  styleWrites
-------------  -----------  -----------
css-vars       1            3          
inline-styles  500          1500       
[2/3] What changed
  CSS variables: one cascade pass on the root.
  Inline styles: write every token on every component → N layouts.
[3/3] What the numbers mean
  Prefer token CSS variables for runtime theme switches.

RESULT: css-vars layouts 1; inline layouts 500 (500 components).
        Theme switch cost: CSS vars ≪ per-node inline styles.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Token tiers.
2. Runtime theming.
3. SSR class themes (26).
4. Measuring style recalc.
5. CSS vars vs JS theme.
6. Bundle size of token graphs.
7. Cascade cost.
8. Design-system packaging.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Token graph bundle size.
2. SSR class theme.

```bash
npx vitest run --config vitest.challenges.config.ts 40-design-tokens-perf
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
