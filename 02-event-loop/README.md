# 02 · Event Loop

> Level: L3 · Part 1 · Builds on: none

> Tasks, microtasks, and why `setTimeout(0)` loses to `Promise.then`.

## The problem

Interviewers ask in what order sync code, `Promise.then` and `setTimeout(fn, 0)` run. Many engineers guess timeout-before-promise or "async means parallel." Getting this wrong leads to jank explanations that do not match Chrome's event loop, and to bugs when you assume a `setTimeout(0)` yields before microtasks drain.

## How it works

![Diagram](../assets/02-event-loop.svg)

One **task** (macrotask) runs to completion. Then the engine drains the **microtask** queue completely (Promise reactions, `queueMicrotask`). Only then may the next macrotask run (timers, I/O, message ports). Rendering opportunities sit between tasks, so a tight microtask chain can starve paint.

This chapter uses a discrete queue model so order is deterministic and CI-stable.

Synchronous code runs to completion on the call stack; only when the stack is empty does the loop drain every microtask and then take the next task, which is why an endless microtask chain starves rendering.

## The code

- [`runEventLoopModel`](event-loop.ts): script ops → observed label order
- [`classicOrder`](event-loop.ts): sync / Promise.then / timeout(0) helper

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
| Risk | Infinite chain starves rendering | Does not wait for the next frame; use rAF for paint-aligned work |
| Fit | Promise/`async` continuations | Yielding to allow input/paint between chunks |

**Model limits:** a discrete queue of tasks, microtasks and one render step; it omits task sources and their priorities, timer clamping, `requestAnimationFrame` timing, idle callbacks and real rendering cost.

## How it's done in production

- HTML Living Standard [event loop](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model)
- Jake Archibald [In the loop](https://www.youtube.com/watch?v=cCOL7MC8GrY)
- Chrome Performance panel: Long Tasks sit on the main-thread task track
- MDN [The event loop](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop): the JavaScript-side model this chapter simulates
- MDN [Using microtasks](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide): when `queueMicrotask` beats a timer

## Interview angle

1. In what order do `setTimeout(0)`, `Promise.then`, and sync code run? *Hint:* Sync code finishes first, then every microtask drains, then the next timer task runs; setTimeout(0) is a macrotask. *Follow-up:* Where does `queueMicrotask` fit?
2. Why can a tight Promise chain starve rendering? *Hint:* The engine drains the whole microtask queue before it may render, so a chain that keeps enqueueing never yields a frame. *Follow-up:* How would you break the chain so a paint can get through?
3. What is a "rendering opportunity" in the HTML event loop? *Hint:* A point between tasks where the browser may update rendering; it is not guaranteed after every single task. *Follow-up:* Which callbacks run inside that rendering step?
4. How does `async/await` map onto microtasks? *Hint:* Each await schedules its continuation as a promise reaction, so the code after await runs as a microtask. *Follow-up:* Where does the code after await run relative to a setTimeout(0)?
5. Why is `setTimeout(fn, 0)` not "next frame"? *Hint:* It queues a clamped timer task unrelated to the frame schedule; use requestAnimationFrame for paint-aligned work. *Follow-up:* When would you choose rAF over setTimeout for an animation?
6. How would you explain jank from a long sync `JSON.parse` using the event loop model? *Hint:* The parse is one uninterruptible task, so input and paint tasks wait in the queue until it finishes. *Follow-up:* How would you split or offload that parse?
7. What happens if a microtask schedules another microtask forever? *Hint:* The microtask queue never empties, so timers, input and rendering never run and the tab freezes. *Follow-up:* How does the starvation guard in the second challenge detect it?
8. How do browsers decide when to paint relative to tasks? *Hint:* They aim for the display refresh, about 16.7 ms at 60 Hz, and render between tasks when something changed. *Follow-up:* Why can a 100 ms task still drop frames when the next task is empty?

## Red flags

- "Async means parallel"
- Assuming `setTimeout(0)` runs before Promises
- Blocking the main thread with sync parse and blaming "the network"
- Chaining microtasks in a loop and expecting the page to stay responsive

## Challenges

1. **`compareMicrotaskApis`**: `queueMicrotask` vs `Promise.then` ordering when both are scheduled in the same turn.
2. **`runWithStarvationGuard`**: warn when microtasks schedule microtasks beyond N.

```bash
npx vitest run --config vitest.challenges.config.ts 02-event-loop
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/02-event-loop).

## Go further

- `requestAnimationFrame` vs timeout vs microtasks
- [Chapter 05](../05-long-tasks-and-yield/) (long tasks): yielding between macrotasks
- [Chapter 07](../07-request-waterfalls/): Promise scheduling and fetch timing
