# 36 · iframe Isolation

> Sandbox + postMessage origin check.

## The problem

Unsandboxed iframes and unchecked `postMessage` accept spoofed origins.

## How it works

![Diagram](../assets/36-iframe-isolation.svg)

Sandbox without `allow-scripts` blocks sinks; origin checks drop spoofs to 0.

## The code

- [`createIframeModel`](iframe-isolation.ts)

## Run it

```bash
npx tsx 36-iframe-isolation/demo.ts
npx vitest run 36-iframe-isolation
```

<!-- demo-output:start -->
```text
SIMULATION: sandbox scripts + postMessage origin checks
[1/3] Sandbox
sandbox        script ran  reason                
-------------  ----------  ----------------------
(none)         false       sandbox-blocks-scripts
allow-scripts  true        allow-scripts         
[2/3] postMessage
checkOrigin  accepted  rejected  spoofAccepted
-----------  --------  --------  -------------
false        10        0         5            
true         5         5         0            
[3/3] What the numbers mean
  Sandbox without allow-scripts blocks sinks; origin checks drop spoofs.

RESULT: scripts blocked=true; spoofAccepted no-check=5 check=0.
        iframe isolation: sandbox + verify event.origin.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. When iframe vs JS integration.
2. Resize/perf.
3. a11y across frames.
4. Cookie partitioning.
5. sandbox tokens.
6. postMessage provenance.
7. CSP frame-ancestors.
8. Payment iframes.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Resize observer bridge.
2. N-iframe cost model.

```bash
npx vitest run --config vitest.challenges.config.ts 36-iframe-isolation
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
