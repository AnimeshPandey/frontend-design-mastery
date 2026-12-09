# 27 · Web Workers

> Worker pool — main-thread blocked ms vs worker.

## The problem

Parsing multi-MB JSON on the main thread creates long tasks and jank.

## How it works

![Diagram](../assets/27-web-workers.svg)

WorkerPool model: main path blocks for job cost; worker path blocks only postMessage overhead.

## The code

- [`createWorkerPool`](web-workers.ts)

## Run it

```bash
npx tsx 27-web-workers/demo.ts
npx vitest run 27-web-workers
```

<!-- demo-output:start -->
```text
SIMULATION: 5MB JSON parse — main thread vs worker pool
[1/3] Main-thread blocked ms
path         mainBlockedMs  completed
-----------  -------------  ---------
main thread  220            1        
worker pool  2              1        
[2/3] What changed
  Worker path only pays postMessage overhead on the main thread.
  Main path blocks for the full parse cost (220ms model).
[3/3] What the numbers mean
  Move CPU-heavy work off the main thread when postMessage cost << work.

RESULT: main blocked 220ms; worker main blocked 2ms.
        Same 5MB parse job — worker keeps the UI thread near zero.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. What work belongs in a Worker?
2. Structured clone vs transferable.
3. Design a pool for image decode.
4. Cancel a running job.
5. SharedWorker vs dedicated.
6. OffscreenCanvas mention.
7. Debugging Worker perf.
8. Yield vs worker decision tree (05).

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. SharedWorker vs dedicated.
2. Cancel in-flight job.

```bash
npx vitest run --config vitest.challenges.config.ts 27-web-workers
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
