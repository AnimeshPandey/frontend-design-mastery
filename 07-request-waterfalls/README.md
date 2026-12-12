# 07 · Request Waterfalls

> Level: L3 · Part 2 · Builds on: 06

> Stop awaiting independent fetches in a loop: measure sequential, parallel and DAG time.

## The problem

A page needs user, config, and feature flags. The code does `await getUser(); await getConfig(); await getFlags();`. Each call takes 200 ms. Users wait ~600 ms even though none of the calls depend on each other. That staircase in the Network panel is a **waterfall**.

## How it works

![Diagram](../assets/07-request-waterfalls.svg)

- **Sequential**: each `await` starts after the previous finishes. Elapsed ≈ sum of latencies.
- **Parallel**: `Promise.all` starts all at once. Elapsed ≈ max latency.
- **DAG**: express dependencies (`c` needs `a` and `b`). Elapsed ≈ longest path, not the sum of every node.

This chapter uses a fake network and injectable clock so the numbers are exact and CI-stable.

## The code

- [`fetchSequential`](request-waterfalls.ts) / [`fetchParallel`](request-waterfalls.ts) / [`fetchDag`](request-waterfalls.ts)
- [`lib/fake-network.ts`](../lib/fake-network.ts): AbortSignal-aware fake `fetch`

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

Parallelism needs care: thundering herds, browser connection limits, and backends that prefer batched APIs. A BFF can collapse waterfalls server-side. Suspense and route loaders change *where* the waterfall appears; the round trips still happen.

**Model limits:** fixed latencies on a fake network with unlimited parallel connections; it omits connection limits, bandwidth sharing, request priorities and latency variance.

## How it's done in production

- [web.dev: RAIL performance model](https://web.dev/articles/rail)
- HTTP/2 multiplexing helps but does not fix sequential `await`
- Framework loaders (Remix, Next, TanStack Router) move fetches earlier, but you still have to measure
- MDN [`Promise.all`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all): parallel fetch with fail-fast
- MDN [`Promise.allSettled`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled): partial-failure isolation, the second challenge
- MDN [`rel=preconnect`](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/rel/preconnect): warm a connection before the request exists
- React docs [`Suspense`](https://react.dev/reference/react/Suspense): how data libraries avoid hiding waterfalls in components

## Interview angle

1. Sketch a waterfall from a bad effect chain. *Hint:* A parent effect fetches, the child mounts only after the data arrives and fetches its own data, so each step waits for the previous render. *Follow-up:* How does moving the fetches into the route loader change the timeline?
2. When is sequential fetch correct? *Hint:* When a request genuinely needs the previous response, such as an id or token, so the dependency forces the order. *Follow-up:* How do you spot a dependency that is not real?
3. How do you compute the critical path of a fetch DAG? *Hint:* Take the longest chain by summed latency along dependency edges; total time equals that chain, not the sum of all requests. *Follow-up:* In the demo, which chain makes the DAG take 400 ms?
4. What are the trade-offs between aggregating on the client and in a BFF? *Hint:* A BFF collapses round trips and hides fan-out from slow clients but adds a hop to own, while client aggregation is simpler but exposes latency. *Follow-up:* When would GraphQL be the aggregation layer instead?
5. Why would you cap concurrency at 4? *Hint:* Browsers and servers throttle per-origin connections, so firing 50 requests just queues them and delays the important ones. *Follow-up:* How would you prioritise critical requests inside the pool?
6. How do you preload data for the next route before the user clicks? *Hint:* Start the route's fetch on hover or intent, or in the route loader, and cache it so navigation reads an in-flight or finished request. *Follow-up:* What do you do when the user never navigates?
7. How do waterfalls interact with SSR/TTFB? *Hint:* Server-side waterfalls add to TTFB because HTML cannot stream until data resolves, so parallel fetching matters even more. *Follow-up:* How does streaming SSR hide a slow dependency?
8. Quote a demo number in an interview answer. *Hint:* Quote the scripted result, such as three 200 ms calls taking 600 ms sequentially but 200 ms in parallel, and state the assumption. *Follow-up:* How would that number change with a concurrency cap of 2?

## Red flags

- `await` in a loop over independent resources
- Waterfalls hidden inside child components mounting late
- Ignoring connection limits when firing 50 parallel calls
- Starting a fetch only after a component mounts instead of when the route is known

## Challenges

1. **`fetchPool`**: `fetchPool(urls, fetch, limit)` runs the requests with at most `limit` in flight.
2. **`fetchSettled`**: partial failure isolation, returning `fulfilled` or `rejected` for each URL.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/07-request-waterfalls).

## Go further

- Chrome DevTools Network waterfall reading
- GraphQL / BFF patterns
- [Chapter 13](../13-typeahead/) typeahead and [chapter 25](../25-client-routing/) routing compose with this
