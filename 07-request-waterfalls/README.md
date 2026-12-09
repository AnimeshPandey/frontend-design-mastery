# 07 · Request Waterfalls

> Stop awaiting independent fetches in a loop — measure sequential vs parallel vs DAG time.

## The problem

A page needs user, config, and feature flags. The code does `await getUser(); await getConfig(); await getFlags();`. Each call takes 200 ms. Users wait ~600 ms even though none of the calls depend on each other. That staircase in the Network panel is a **waterfall**.

## How it works

![Diagram](../assets/07-request-waterfalls.svg)

- **Sequential** — each `await` starts after the previous finishes. Elapsed ≈ sum of latencies.
- **Parallel** — `Promise.all` starts all at once. Elapsed ≈ max latency.
- **DAG** — express dependencies (`c` needs `a` and `b`). Elapsed ≈ longest path, not the sum of every node.

This chapter uses a fake network and injectable clock so the numbers are exact and CI-stable.

## The code

- [`fetchSequential`](request-waterfalls.ts) / [`fetchParallel`](request-waterfalls.ts) / [`fetchDag`](request-waterfalls.ts)
- [`lib/fake-network.ts`](../lib/fake-network.ts) — AbortSignal-aware fake `fetch`

## Run it

```bash
npx tsx 07-request-waterfalls/demo.ts
npx vitest run 07-request-waterfalls
```

<!-- demo-output:start -->
```text
SIMULATION: three resources, each 200 ms on the fake network
[1/3] Sequential await vs Promise.all vs a small DAG
strategy                      elapsed ms  requests
----------------------------  ----------  --------
sequential (await in a loop)  600         3       
parallel (Promise.all)        200         3       
DAG: c depends on a,b         400         3       
[2/3] What changed
  Sequential paid for every hop. Parallel paid for the slowest hop.
  The DAG paid longest-path time (a|b then c), not the sum of all three.
[3/3] What the numbers mean
  Independent data should not be awaited in a loop — that is a waterfall.

RESULT: sequential 600 ms; parallel 200 ms; DAG 400 ms.
        Three 200 ms resources: waterfalls add; parallelism and DAGs don't.
```
<!-- demo-output:end -->

## Trade-offs

Parallelism needs care: thundering herds, browser connection limits, and backends that prefer batched APIs. A BFF can collapse waterfalls server-side. Suspense and route loaders change *where* the waterfall appears — they do not delete physics.

## How it's done in production

- [web.dev: Avoid network waterfalls](https://web.dev/articles/rail)
- HTTP/2 multiplexing helps but does not fix sequential `await`
- Framework loaders (Remix, Next, TanStack Router) move fetches earlier — still measure

## Interview angle

1. Sketch a waterfall from a bad effect chain. *Follow-up:* fix it.
2. When is sequential fetch correct?
3. How do you compute the critical path of a fetch DAG?
4. Client vs BFF aggregation — trade-offs?
5. Cap concurrency to 4 — why?
6. Preload next-route data — how?
7. How do waterfalls interact with SSR/TTFB?
8. Quote a demo number in an interview answer.

## Red flags

- `await` in a loop over independent resources
- Waterfalls hidden inside child components mounting late
- Ignoring connection limits when firing 50 parallel calls

## Challenges

1. **`fetchPool(urls, fetch, limit)`** — concurrency cap.
2. **`fetchSettled`** — partial failure isolation (`fulfilled` / `rejected` per URL).

## Go further

- Chrome DevTools Network waterfall reading
- GraphQL / BFF patterns
- Chapter 13 typeahead and chapter 25 routing compose with this
