# 25 · Client Routing

> History, match, params, scroll restore, blockers.

## The problem

SPAs own history: deep links, back/forward scroll, dirty-form leave blockers.

## How it works

![Diagram](../assets/25-client-routing.svg)

RouterModel stack of `{pathname,scrollY}`, param match, blocker when dirty.

## The code

- [`createRouter`](client-routing.ts)

## Run it

```bash
npx tsx 25-client-routing/demo.ts
npx vitest run 25-client-routing
```

<!-- demo-output:start -->
```text
SIMULATION: 100 navigations — scroll restore, blockers, params
[1/3] History + match
metric                  value
----------------------  -----
history length          2    
param parses ok         50   
scroll restores (back)  50   
blocked dirty nav       1    
[2/3] What changed
  Back/forward reuses history entries with saved scrollY.
  Dirty form sets a blocker so navigate returns blocked.
[3/3] What the numbers mean
  Sample match /users/42 → name=user id=42

RESULT: params 50/50; scroll restores 50; blocked 1.
        History keeps scroll Y; dirty forms block navigation.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Design client routing for a dashboard. *Follow-up:* Deep links.
2. Scroll restoration strategy.
3. Route loaders vs waterfalls (07).
4. Code-split per route (17).
5. Dirty-form blockers.
6. Nested layouts.
7. MPA vs SPA vs hybrid.
8. Back button + modal routes.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Nested layouts/outlets.
2. Parallel routes model.

```bash
npx vitest run --config vitest.challenges.config.ts 25-client-routing
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
