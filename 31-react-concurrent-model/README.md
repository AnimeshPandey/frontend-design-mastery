# 31 · React Concurrent Model

> Transition vs urgent ordering; Suspense fallback timing. (No react package.)

## The problem

Urgent clicks should preempt low-priority list transitions; Suspense needs a timed fallback model.

## How it works

![Diagram](../assets/31-react-concurrent-model.svg)

Scheduler flushes urgent before transition; Suspense tracks fallback-visible ms under fake delay.

## The code

- [`createScheduler`](react-concurrent-model.ts), [`createSuspense`](react-concurrent-model.ts)

## Run it

```bash
npx tsx 31-react-concurrent-model/demo.ts
npx vitest run 31-react-concurrent-model
```

<!-- demo-output:start -->
```text
SIMULATION: urgent vs transition ordering; Suspense fallback timing
[1/3] Commit order
step  id             
----  ---------------
1     urgent-click   
2     transition-list
[2/3] Suspense
moment    status/fallback  fallbackMs
--------  ---------------  ----------
t=0 read  pending          0         
t=50      pending          50        
t=100     ready            100       
[3/3] What the numbers mean
  Urgent updates preempt transitions; Suspense shows fallback for the delay.

RESULT: commit order: urgent-click → transition-list; fallback visible 100ms.
        startTransition yields to urgent clicks; Suspense times the fallback.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. startTransition vs setState.
2. Suspense waterfalls vs 07.
3. Hydration + Suspense (26).
4. When concurrent doesn’t help.
5. Lanes intuition.
6. Tearing risks.
7. useDeferredValue.
8. Measuring INP under transitions.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Tearing detection.
2. Suspense waterfall vs parallel.

```bash
npx vitest run --config vitest.challenges.config.ts 31-react-concurrent-model
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
