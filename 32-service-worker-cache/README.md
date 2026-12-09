# 32 · Service Worker Cache

> Cache-first hit ratio; skipWaiting lifecycle.

## The problem

Offline shells and update UX need a clear install → waiting → activate model.

## How it works

![Diagram](../assets/32-service-worker-cache.svg)

ServiceWorkerModel precaches, serves cache-first, and skipWaiting activates the waiting worker.

## The code

- [`createServiceWorkerModel`](service-worker-cache.ts)

## Run it

```bash
npx tsx 32-service-worker-cache/demo.ts
npx vitest run 32-service-worker-cache
```

<!-- demo-output:start -->
```text
SIMULATION: cache-first navigations + skipWaiting update
[1/3] Cache-first hit ratio
metric          value
--------------  -----
hits            5    
misses          2    
hit ratio       0.71 
active version  v1   
[2/3] Version bump
phase              waiting  clients
-----------------  -------  -------
v2 installed       v2       4      
after skipWaiting  -        4      
[3/3] What the numbers mean
  Precache hits raise ratio; skipWaiting activates the waiting worker.

RESULT: cache-first hit ratio 0.71 (5h/2m); skipWaiting clients 4.
        SW lifecycle: install → waiting → activate; cache-first serves precache.
```
<!-- demo-output:end -->

## Trade-offs

See interview prompts and red flags — measure before adopting the heavier path.

## How it's done in production

Patterns mirror browser APIs and common libraries; this chapter ships a falsifiable model, not a framework binding.

## Interview angle

1. Precache budget.
2. Bypass for APIs.
3. Update/reload UX.
4. Security scope.
5. Contrast HTTP cache (06).
6. skipWaiting risks.
7. Versioned caches.
8. Measuring hit ratio.

## Red flags

- Shipping the “obvious” approach without a metric from the demo
- Ignoring the challenge APIs until production pages

## Challenges

1. Stale-while-revalidate.
2. Bypass API cache.

```bash
npx vitest run --config vitest.challenges.config.ts 32-service-worker-cache
```

## Go further

- Adjacent chapters in STUDY_PLAN weeks 6–8
- Re-run the demo after changing one constant; predict first
