# 26 · SSR & Hydration

> Server HTML vs client render; mismatch counters.

## The problem

`Date.now()` / `Math.random()` in render make server HTML disagree with the client — React hydration warnings, broken event handlers.

## How it works

![Diagram](../assets/26-ssr-hydration.svg)

HydrationModel checksums / token-compares server HTML to client render and counts mismatches.

## The code

- [`createHydrationModel`](ssr-hydration.ts), [`renderWithNow`](ssr-hydration.ts)

## Run it

```bash
npx tsx 26-ssr-hydration/demo.ts
npx vitest run 26-ssr-hydration
```

<!-- demo-output:start -->
```text
SIMULATION: SSR HTML vs client render — Date.now / random mismatches
[1/3] Mismatch counters
case                     mismatches
-----------------------  ----------
Date.now in render       1         
fixed seed / stable      0         
Math.random ×10 renders  10        
[2/3] What changed
  Non-deterministic render inputs diverge server HTML from client.
  Identical inputs checksum-match → 0 mismatches.
[3/3] What the numbers mean
  Guard browser-only values or suppressHydrationWarning for known hosts.

RESULT: Date.now → 1 mismatch(es); stable → 0; random×10 → 10.
        Identical render inputs ⇒ 0 hydration mismatches.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. When do you SSR? *Follow-up:* When not?
2. What is a hydration mismatch?
3. Streaming SSR for LCP.
4. Selective hydration.
5. Auth-gated SSR caching pitfalls.
6. Client-only libraries.
7. SSG/ISR vs SSR.
8. Measure TTFB vs hydration CPU.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Streaming SSR chunk order.
2. Selective hydration priority.

```bash
npx vitest run --config vitest.challenges.config.ts 26-ssr-hydration
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
