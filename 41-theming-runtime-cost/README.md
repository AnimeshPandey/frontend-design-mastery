# 41 · Theming Runtime Cost

> FOUC frames without pre-hydration theme vs blocker.

## The problem

Without an inline theme blocker, first paint uses the wrong scheme then flips (FOUC).

## How it works

![Diagram](../assets/41-theming-runtime-cost.svg)

bootWithoutBlocker counts FOUC frames; bootWithBlocker → 0; contrast audit flags fg===bg.

## The code

- [`createThemingModel`](theming-runtime-cost.ts)

## Run it

```bash
npx tsx 41-theming-runtime-cost/demo.ts
npx vitest run 41-theming-runtime-cost
```

<!-- demo-output:start -->
```text
SIMULATION: FOUC without pre-hydration theme vs inline blocker
[1/3] Boot strategies
strategy        foucFrames  applied
--------------  ----------  -------
no-blocker      2           dark   
inline-blocker  0           dark   
[2/3] Contrast audit
  contrast failures: 1
[3/3] What the numbers mean
  Inline blocker reads prefers-color-scheme / stored pref before paint.

RESULT: FOUC frames without blocker 2; with blocker 0; contrast fails 1.
        Pre-hydration theme script → 0 FOUC frames.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Avoiding theme flash.
2. System vs user pref.
3. a11y contrast.
4. CSS vs canvas theming (38).
5. prefers-color-scheme.
6. Class on html.
7. Storage of theme pref.
8. Measuring FOUC frames.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Paint containment theme islands.
2. System vs user pref precedence.

```bash
npx vitest run --config vitest.challenges.config.ts 41-theming-runtime-cost
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
