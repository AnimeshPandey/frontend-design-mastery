# 19 · Memory Leaks

> SPA navigations without teardown retain listeners; cleanup keeps growth flat.

## The problem

Every route mount adds `resize`/`scroll` listeners. Without `onUnmount` teardown, 50 visits retain ≥ 50 listeners and detached page nodes. Chrome’s Memory panel shows a rising sawtooth that never returns to baseline.

## How it works

![Diagram](../assets/19-memory-leaks.svg)

- `SpaNavigator.navigate` runs previous cleanup when present.
- Listeners registered via `addListener` are removed only if `onUnmount` is provided.
- dispose is idempotent; counts never go negative.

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

## How it's done in production

- Chrome Memory panel docs
- React useEffect cleanup patterns (production notes)
- WeakMap/WeakRef for caches

## Interview angle

1. SPA memory grows on navigation — diagnose. *Follow-up:* Tools.
2. Classic effect leak patterns.
3. Detached DOM retained by closures.
4. Caches without bounds.
5. WebSocket cleanup on leave.
6. Heap snapshot methodology.
7. WeakRef — when useful?
8. How demos assert flat listeners?

## Red flags

- Subscriptions without teardown
- Global listeners in constructors
- Unbounded module-level caches
- Ignoring detached DOM

## Challenges

1. **`detectDetachedRetention`** — closure-retained nodes.
2. **`WeakRefCache`** — GC-friendly map.

## Go further

- Chapter 28 realtime teardown
- Performance panel allocation instrumentation
