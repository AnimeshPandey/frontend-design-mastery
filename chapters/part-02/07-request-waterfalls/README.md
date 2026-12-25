# 07 · Request Waterfalls

> Level: L3 · Part 2 · Builds on: 06

> Stop awaiting independent fetches in a loop: measure sequential, parallel and DAG time.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/07-request-waterfalls/). Bug cases on this topic: [Parallel Subagents and Race Conditions](https://frontendcasebook.com/subagent-parallel-race/), [async/await Looks Sequential (It Isn't)](https://frontendcasebook.com/async-await-sequential-trap/).
<!-- casebook:end -->

## The problem

A page needs user, config, and feature flags. The code does `await getUser(); await getConfig(); await getFlags();`. Each call takes 200 ms. Users wait ~600 ms even though none of the calls depend on each other. That staircase in the Network panel is a **waterfall**.

## How it works

![Diagram: a→b→c, then Promise.all, then DAG](diagram.svg)

- **Sequential**: each `await` starts after the previous finishes. Elapsed ≈ sum of latencies.
- **Parallel**: start every call, then `Promise.all` waits for them all. Elapsed ≈ max latency.
- **DAG**: express dependencies (`c` needs `a` and `b`). Elapsed ≈ longest path, not the sum of every node.

The model uses a fake network and an injectable clock so runs are deterministic and CI-stable; the demo prints the time each dependency shape implies.

The third comparison puts the same idea on a real page. A dashboard needs the user, then the org, then 6 widgets, then each widget's details: four levels of dependency. `pageReady` gives each level one round trip plus 30 ms of server time, and the route's code two round trips plus 100 ms. Fetching in component effects waits for the code, then walks the chain: 2020 ms on a 300 ms round trip. A route loader that starts with navigation overlaps the chain with the code: 1320 ms. Taking the org id from the URL removes two false dependencies, so only widgets and their details remain in a row: 700 ms, the time the code takes anyway. One BFF call that runs the whole chain inside the data center needed a single browser round trip and was also ready at 700 ms. On a 40 ms round trip the four plans were ready at 460, 280, 180 and 180 ms: the order is the same, but slow networks multiply every extra level.

## The code

- [`fetchSequential`](request-waterfalls.ts) / [`fetchParallel`](request-waterfalls.ts) / [`fetchDag`](request-waterfalls.ts)
- [`lib/fake-network.ts`](../../../lib/fake-network.ts): AbortSignal-aware fake `fetch`

## Run it

```bash
npx tsx chapters/part-02/07-request-waterfalls/demo.ts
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
[3/3] A dashboard: user, then org, then 6 widgets, then their details, on two networks
where the fetches start                                             browser round trips in a row  ready on 40 ms RTT  ready on 300 ms RTT
------------------------------------------------------------------  ----------------------------  ------------------  -------------------
fetch in component effects after the code loads                     4                             460                 2020
route loader started with navigation                                4                             280                 1320
route loader with only the real dependencies (org id from the URL)  2                             180                 700
one BFF call that runs the chain inside the data center             1                             180                 700

RESULT: sequential 600 ms; parallel 200 ms; DAG 400 ms.
        Three 200 ms resources: waterfalls add; parallelism and DAGs don't.
        on a 300 ms round trip the dashboard was ready at 2020 ms fetching in effects, 1320 with a route loader, 700 once false dependencies were removed, and 700 with one BFF call; on 40 ms: 460, 280, 180 and 180.
```
<!-- demo-output:end -->

## Trade-offs

Parallelism needs care: thundering herds, browser connection limits, and backends that prefer batched APIs. A BFF can collapse waterfalls server-side. Suspense and route loaders change *where* and *when* fetches start; each real dependency still costs a round trip.

Count the round trips in a row, not the requests: fourteen requests in four levels cost four round trips, and on a slow network each level costs more than the server work behind it.

**Model limits:** fixed latencies on a fake network with unlimited parallel connections; it omits connection limits, bandwidth sharing, request priorities and latency variance; the dashboard comparison uses one fixed round trip per level, 30 ms of server time per call and a fixed code download.

## How it's done in production

- [web.dev: RAIL performance model](https://web.dev/articles/rail), which now points to Core Web Vitals for performance goals
- HTTP/2 multiplexing helps but does not fix sequential `await`
- Route loaders (React Router, the successor to Remix v2, and TanStack Router) and Next.js server components move fetches earlier, but you still have to measure
- MDN [`Promise.all`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all): parallel fetch with fail-fast
- MDN [`Promise.allSettled`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled): partial-failure isolation, the second challenge
- MDN [`rel=preconnect`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preconnect): warm a connection before the request exists
- React docs [`Suspense`](https://react.dev/reference/react/Suspense): shows a fallback while Suspense-enabled data loads, and does not detect fetches made in Effects

## Interview angle

1. Sketch a waterfall caused by fetching in effects. *Hint:* The parent fetches, the child mounts after the data arrives and fetches its own: on a 300 ms round trip the dashboard took 2020 ms. *Follow-up:* What changes when the fetches move into the route loader?
2. When is a sequential fetch correct? *Hint:* When a request needs the previous response, such as an id or a token; three 200 ms calls took 600 ms in a row and 200 ms in parallel. *Follow-up:* How do you spot a dependency that is not real?
3. How do you find the critical path of a fetch graph? *Hint:* Take the longest chain of dependent requests; the demo's graph took 400 ms because c needs a and b. *Follow-up:* Which edge would you remove first?
4. Why does a route loader help even when the chain is unchanged? *Hint:* It starts the chain with navigation, in parallel with the code: 1320 ms instead of 2020 on a 300 ms round trip. *Follow-up:* What does the component render while the loader runs?
5. How would you remove a false dependency in practice? *Hint:* Put the id the next request needs into the URL or the session, so the org and widget calls start at once: 700 ms. *Follow-up:* What risk does trusting an id from the URL add?
6. When is a backend for frontend worth it? *Hint:* One browser round trip and the chain runs over 2 ms data-center hops: 700 ms on the slow network, with room to spare. *Follow-up:* What do you now own that the client used to?
7. Why would you cap request concurrency? *Hint:* Over HTTP/1.1 browsers open about six connections per origin and queue the rest, and HTTP/2 servers can cap concurrent streams; challenge 1 builds a pool. *Follow-up:* How would you put critical requests first inside the pool?
8. How do waterfalls affect server rendering? *Hint:* A server-side chain adds to time to first byte because HTML waits for data; streaming lets the shell go first. *Follow-up:* Which part of the page would you stream last?

## Red flags

- `await` in a loop over independent resources
- Waterfalls hidden inside child components mounting late
- Ignoring connection limits when firing 50 parallel calls
- Starting a fetch only after a component mounts instead of when the route is known

## Challenges

1. **`fetchPool`**: `fetchPool(urls, fetch, limit)` runs the requests with at most `limit` in flight.
2. **`fetchSettled`**: partial failure isolation, returning `fulfilled` or `rejected` for each URL.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-02/07-request-waterfalls).

## Go further

- Chrome DevTools Network waterfall reading
- GraphQL / BFF patterns
- [Chapter 13](../../part-03/13-typeahead/) typeahead and [chapter 25](../../part-06/25-client-routing/) routing compose with this
