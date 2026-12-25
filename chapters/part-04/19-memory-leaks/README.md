# 19 · Memory Leaks

> Level: L4 · Part 4 · Builds on: 02

> SPA navigations without teardown retain listeners; cleanup keeps growth flat.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/19-memory-leaks/). Bug cases on this topic: [WeakMap for DOM Metadata (Safely)](https://frontendcasebook.com/weakmap-dom-metadata/).
<!-- casebook:end -->

## The problem

Every route mount adds `resize`/`scroll` listeners. Without `onUnmount` teardown, 50 visits retain ≥ 50 listeners and detached page nodes. In a Chrome Performance recording with the Memory checkbox on, the JS heap and listener count climb and never return to baseline.

## How it works

![Diagram: listen, then cleanup, then leak=0](diagram.svg)

- `SpaNavigator.navigate` runs previous cleanup when present.
- Listeners registered via `addListener` are removed only if `onUnmount` is provided.
- dispose is idempotent; counts never go negative.

Each route mount registers its listeners and may supply an `onUnmount`, and navigating away runs the previous page's cleanup before the next mount. The model counts live listeners and retained nodes, so growth shows up as a number instead of a heap chart.

To find a leak in a real app, take a heap snapshot, repeat the suspect navigation several times, take another and compare them. Objects whose count grows with each repeat, and detached DOM nodes still held by a listener, timer or closure, are the usual suspects; typing `Detached` into a snapshot's class filter lists those nodes. Meta's open-source MemLab automates the repeat-and-compare loop in a headless browser, so a leak can fail CI. A cache keyed by DOM nodes or objects belongs in a `WeakMap`, which lets the key be collected.

The third comparison measures a leak with no missing cleanup: a cache with no bound. `zipfKeys` opens 14,400 items over 8 hours from a set of 5,000, with popular items opened far more often, each 10 to 200 KB. An unbounded `Map` hit 78% of the time and held 334.7 MB by the end and was still growing. An LRU of 1,000 entries kept 64% hits in 108 MB, and one of 200 entries 40% in 23.2 MB at peak. An LRU capped by size hit 39% and never went over 20 MB, and dropping entries unused for 10 minutes peaked at 24.9 MB for 40%. Past the first few hundred entries, each extra megabyte bought fewer hits.

## The code

- [`createSpaNavigator`](memory-leaks.ts)

## Run it

```bash
npx tsx chapters/part-04/19-memory-leaks/demo.ts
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
[3/3] A dashboard tab left open 8 hours: 14,400 opens of 5,000 items, 10 to 200 KB each
cache                               hit rate %  MB held at the end  peak MB
----------------------------------  ----------  ------------------  -------
unbounded Map                       78          334.7               334.7
LRU, at most 200 entries            40          21.5                23.2
LRU, at most 1,000 entries          64          107.2               108
LRU, at most 20 MB                  39          20                  20
drop entries unused for 10 minutes  40          21.6                24.9

RESULT: no cleanup listeners=100; with cleanup listeners=2.
        50 mount/unmount cycles: without cleanup retained listeners ≥ 50; with cleanup → flat.
        8 hours: an unbounded cache hit 78% and held 334.7 MB; LRU of 1,000 entries 64% in 108 MB; LRU of 200 entries 40% in 23.2 MB; LRU of 20 MB 39%; a 10-minute TTL 40% with a peak of 24.9 MB.
```
<!-- demo-output:end -->

## Trade-offs

| | Explicit cleanup | GC-only hope |
|---|---|---|
| Listeners | Deterministic | Leak until refresh |
| Caches | Need bounds/WeakRef | Unbounded growth |
| Diagnosis | Assert flat counts | Heap snapshots |

Explicit teardown costs discipline on every subscription but makes leaks testable: assert the count returns to baseline. Weak references help caches yet give no timing guarantee, so they complement cleanup rather than replace it.

Bound every long-lived cache by bytes or by age as well as by entry count, because entry sizes vary. Size the bound from the hit rate you need: the curve flattens long before memory stops growing.

**Model limits:** counts listeners and retained nodes per route; it omits real garbage collection, closures that keep large objects alive and detached DOM held by caches. The cache comparison draws opens from one Zipf distribution, ignores per-entry overhead and treats every miss as equally costly.

## How it's done in production

- Chrome DevTools [Fix memory problems](https://developer.chrome.com/docs/devtools/memory-problems): heap growth in Performance recordings, detached DOM trees and allocation timelines
- Chrome DevTools [Heap snapshots](https://developer.chrome.com/docs/devtools/memory-problems/heap-snapshots): the Comparison view, which diffs two snapshots to find objects an action left behind
- MDN [Memory management](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Memory_management): reachability, the only thing the collector cares about
- MDN [`WeakRef`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakRef): and its explicit warning about collection timing

## Interview angle

1. How would you diagnose a single-page app whose memory grows on navigation? *Hint:* Repeat the navigation between heap snapshots and compare them; after 50 cycles the demo held 100 listeners without cleanup and 2 with it. *Follow-up:* Which DevTools views would you use?
2. What are the classic effect-cleanup leak patterns? *Hint:* Adding listeners or subscriptions in an effect without returning a cleanup: each of 50 visits left a resize and a scroll listener behind. *Follow-up:* How would you catch it in code review?
3. Can a cache leak without any bug? *Hint:* An unbounded `Map` held 334.7 MB after 8 hours and was still growing. *Follow-up:* How would you notice this in production?
4. How do you choose a cache bound? *Hint:* 200 entries hit 40% in 23.2 MB, 1,000 entries 64% in 108 MB and no bound 78% in 334.7 MB: pick the point where the curve flattens. *Follow-up:* What would make a miss expensive enough to justify more memory?
5. Why bound a cache by bytes instead of entries? *Hint:* Entry sizes vary, so a count only loosely bounds memory; a 20 MB cap never went over 20 MB. *Follow-up:* How do you estimate an entry's size in JavaScript?
6. How can closures keep detached DOM nodes alive? *Hint:* A listener or timer closing over a removed node keeps it and its subtree reachable (challenge 1). *Follow-up:* How do you find the retaining path in a snapshot?
7. When is `WeakRef` useful, and when is it not? *Hint:* It suits caches of objects you can recompute, but collection timing is unspecified, so it must never carry correctness (challenge 2). *Follow-up:* What breaks if the target is collected mid-use?
8. What must you clean up for WebSockets and EventSource when leaving a route? *Hint:* Close them and remove their handlers on unmount, or they keep the page's state alive and keep firing. *Follow-up:* How do you avoid a reconnect storm when the route remounts?

## Red flags

- Subscriptions without teardown
- Global listeners in constructors
- Unbounded module-level caches
- Ignoring detached DOM

## Challenges

1. **`detectDetachedRetention`**: flag nodes still retained by closures after unmount.
2. **`WeakRefCache`**: a cache whose entries the garbage collector may reclaim.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-04/19-memory-leaks).

## Go further

- [Chapter 28](../../part-06/28-realtime-transport/) realtime reconnects and backoff
- Memory panel allocation timeline
