# 02 · Event Loop

> Tasks, microtasks, and why `setTimeout(0)` loses to `Promise.then`.

## The problem

Interviewers ask: sync code, `Promise.then`, `setTimeout(fn, 0)` — what order? Many engineers guess timeout-before-promise or “async means parallel.” Getting this wrong leads to jank explanations that do not match Chrome’s event loop, and to bugs when you assume a `setTimeout(0)` yields before microtasks drain.

## How it works

![Diagram](../assets/02-event-loop.svg)

One **task** (macrotask) runs to completion. Then the engine drains the **microtask** queue completely (Promise reactions, `queueMicrotask`). Only then may the next macrotask run (timers, I/O, message ports). Rendering opportunities sit between tasks — a tight microtask chain can starve paint.

This chapter uses a discrete queue model so order is deterministic and CI-stable.

## The code

- [`runEventLoopModel`](event-loop.ts) — script ops → observed label order
- [`classicOrder`](event-loop.ts) — sync / Promise.then / timeout(0) helper

## Run it

```bash
npx tsx 02-event-loop/demo.ts
npx vitest run 02-event-loop
```

<!-- demo-output:start -->
```text
SIMULATION: sync + Promise.then + setTimeout(0) on a model event loop
[1/3] Classic interview order
step  label       
----  ------------
1     sync        
2     promise-then
3     timeout-0   
[2/3] Two timeouts and two microtasks scheduled from one script
phase              labels                                                               
-----------------  ---------------------------------------------------------------------
observed order     script-start → script-end → micro-1 → micro-2 → timeout-A → timeout-B
macrotasks queued  2                                                                    
microtasks queued  2                                                                    
[3/3] What the numbers mean
  After the script task, every microtask runs before the next macrotask.
  setTimeout(0) is a macrotask — it loses to Promise.then.

RESULT: classic order: sync → promise-then → timeout-0.
        Microtasks drain before the next macrotask; timeout(0) is not 'immediately'.
```
<!-- demo-output:end -->

**Experiment:** Add another `{ kind: "promise", label: "micro-3" }` in `demo.ts`. Guess where it lands relative to `timeout-A`.

## Trade-offs

| | Microtasks | Macrotasks (`setTimeout`) |
|---|---|---|
| Timing | After current task, before next timer | Scheduled delay; minimum clamp in browsers |
| Risk | Infinite chain starves rendering | Not “next frame” — use rAF for paint-aligned work |
| Fit | Promise/`async` continuations | Yielding to allow input/paint between chunks |

## How it's done in production

- HTML Living Standard [event loop](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model)
- Jake Archibald [In the loop](https://www.youtube.com/watch?v=cCOL7MC8GrY)
- Chrome Performance panel: Long Tasks sit on the main-thread task track

## Interview angle

1. In what order do `setTimeout(0)`, `Promise.then`, and sync code run? *Follow-up:* Where does `queueMicrotask` fit?
2. Why can a tight Promise chain starve rendering?
3. What is a “rendering opportunity” in the HTML event loop?
4. How does `async/await` map onto microtasks?
5. Why is `setTimeout(fn, 0)` not “next frame”?
6. How would you explain jank from a long sync `JSON.parse` using the event loop model?
7. What happens if a microtask schedules another microtask forever?
8. How do browsers decide when to paint relative to tasks?

## Red flags

- “Async means parallel”
- Assuming `setTimeout(0)` runs before Promises
- Blocking the main thread with sync parse and blaming “the network”

## Challenges

1. **`compareMicrotaskApis`** — `queueMicrotask` vs `Promise.then` ordering when both are scheduled in the same turn.
2. **`runWithStarvationGuard`** — warn when microtasks schedule microtasks beyond N.

```bash
npx vitest run --config vitest.challenges.config.ts 02-event-loop
```

## Go further

- `requestAnimationFrame` vs timeout vs microtasks
- Chapter 05 (long tasks) — yielding between macrotasks
- Chapter 07 — Promise scheduling and fetch timing
