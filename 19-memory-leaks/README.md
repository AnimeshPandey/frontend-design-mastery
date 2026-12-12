# 19 · Memory Leaks

> Level: L4 · Part 4 · Builds on: 02

> SPA navigations without teardown retain listeners; cleanup keeps growth flat.

## The problem

Every route mount adds `resize`/`scroll` listeners. Without `onUnmount` teardown, 50 visits retain ≥ 50 listeners and detached page nodes. Chrome's Memory panel shows a rising sawtooth that never returns to baseline.

## How it works

![Diagram](../assets/19-memory-leaks.svg)

- `SpaNavigator.navigate` runs previous cleanup when present.
- Listeners registered via `addListener` are removed only if `onUnmount` is provided.
- dispose is idempotent; counts never go negative.

Each route mount registers its listeners and returns a cleanup, and navigating away runs the previous cleanup before the next mount. The model counts live listeners and retained nodes, so growth shows up as a number instead of a heap chart.

To find a leak in a real app, take a heap snapshot, repeat the suspect navigation several times, take another and compare them. Objects whose count grows by the same amount on each repeat, and detached DOM nodes still held by a listener, timer or closure, are the usual causes; typing `Detached` into a snapshot's class filter lists those nodes. Meta's open-source MemLab automates the repeat-and-compare loop in a headless browser, so a leak can fail CI. A cache keyed by DOM nodes or objects belongs in a `WeakMap`, which lets the key be collected.

## The code

- [`createSpaNavigator`](memory-leaks.ts)

## Run it

```bash
npx tsx 19-memory-leaks/demo.ts
npx vitest run 19-memory-leaks
```

<!-- demo-output:start -->
```text
SIMULATION: 50 SPA mount/unmount cycles
[1/3] Listeners retained with vs without cleanup
strategy                cycles  listeners  retained nodes
----------------------  ------  ---------  --------------
no cleanup              50      100        50            
with onUnmount cleanup  50      2          1             
[2/3] What changed
  Leaky navigations stacked resize+scroll listeners every visit.
  Cleanup tore listeners down on leave — count stayed flat.
[3/3] What the numbers mean
  Subscriptions without teardown grow linearly with navigations.

RESULT: no cleanup listeners=100; with cleanup listeners=2.
        50 mount/unmount cycles: without cleanup retained listeners ≥ 50; with cleanup → flat.
```
<!-- demo-output:end -->

## Trade-offs

| | Explicit cleanup | GC-only hope |
|---|---|---|
| Listeners | Deterministic | Leak until refresh |
| Caches | Need bounds/WeakRef | Unbounded growth |
| Diagnosis | Assert flat counts | Heap snapshots |

Explicit teardown costs discipline on every subscription but makes leaks testable: assert the count returns to baseline. Weak references help caches yet give no timing guarantee, so they complement cleanup rather than replace it.

**Model limits:** counts listeners and retained nodes per route; it omits real garbage collection, closures that keep large objects alive and detached DOM held by caches.

## How it's done in production

- Chrome DevTools [Fix memory problems](https://developer.chrome.com/docs/devtools/memory-problems): the sawtooth, detached nodes and allocation timelines
- Chrome DevTools [Heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots): diffing retained size by constructor
- MDN [Memory management](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Memory_management): reachability, the only thing the collector cares about
- MDN [`WeakRef`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakRef): and its explicit warning about collection timing

## Interview angle

1. How would you diagnose a single-page app whose memory grows on navigation? *Hint:* Reproduce with repeated navigations, take heap snapshots before and after, and compare retained detached nodes and listeners. *Follow-up:* Which DevTools views would you use?
2. What are the classic effect-cleanup leak patterns? *Hint:* Subscribing or adding listeners in an effect without returning a cleanup, or capturing stale props in long-lived callbacks. *Follow-up:* How would you catch it in a code review?
3. How can closures keep detached DOM nodes alive? *Hint:* A listener or timer holding a closure over a removed node keeps the node and its subtree reachable until the callback is released. *Follow-up:* How do you find the retaining path in a snapshot?
4. How do you bound a cache that would otherwise grow without limit? *Hint:* Cap size with LRU or TTL eviction, so memory is bounded by policy and not by usage. *Follow-up:* What do you evict first?
5. What must you clean up for WebSockets and EventSource when leaving a route? *Hint:* Close the socket or source and remove its handlers on unmount, otherwise it keeps the page's state alive and keeps firing. *Follow-up:* How do you avoid a reconnect storm when the route remounts?
6. What is a sound heap snapshot methodology? *Hint:* Force a GC, snapshot, perform the action several times, snapshot again and diff by constructor and retained size. *Follow-up:* Why force a GC before each snapshot?
7. When is WeakRef useful, and when is it not? *Hint:* WeakRef suits caches of recomputable objects, but collection timing is unspecified, so it must never carry correctness. *Follow-up:* What breaks if the target is collected mid-use?
8. How does the demo assert that listener counts stay flat? *Hint:* It runs 50 mount and unmount cycles and compares live listener counts with and without cleanup, 100 versus 2 in the demo. *Follow-up:* Why is a count a better assertion than a heap size?

## Red flags

- Subscriptions without teardown
- Global listeners in constructors
- Unbounded module-level caches
- Ignoring detached DOM

## Challenges

1. **`detectDetachedRetention`**: flag nodes still retained by closures after unmount.
2. **`WeakRefCache`**: a cache whose entries the garbage collector may reclaim.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/19-memory-leaks).

## Go further

- [Chapter 28](../28-realtime-transport/) realtime teardown
- Performance panel allocation instrumentation
