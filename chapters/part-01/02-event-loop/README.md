# 02 · Event Loop

> Level: L3 · Part 1 · Builds on: none

> Tasks, microtasks, and why `setTimeout(0)` loses to `Promise.then`.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/02-event-loop/). Bug cases on this topic: [MutationObserver vs Polling](https://frontendcasebook.com/mutation-observer-vs-polling/), [passive: true and Scroll Jank](https://frontendcasebook.com/passive-scroll-listener/), [The Event Loop: One Thread, Many Queues](https://frontendcasebook.com/event-loop-one-thread/), [Why microtasks run before paint](https://frontendcasebook.com/microtasks-before-render/).
<!-- casebook:end -->

## The problem

Interviewers ask in what order sync code, `Promise.then` and `setTimeout(fn, 0)` run. Many engineers guess timeout-before-promise or "async means parallel." Getting this wrong leads to jank explanations that do not match Chrome's event loop, and to bugs when you assume a `setTimeout(0)` yields before microtasks drain.

## How it works

![Diagram: stack, then microtasks, then macrotask](diagram.svg)

One **task** (macrotask) runs to completion. Then the engine drains the **microtask** queue completely (Promise reactions, `queueMicrotask`). Only then may the next macrotask run (timers, I/O, message ports). Rendering opportunities sit between tasks, so a tight microtask chain can starve paint.

This chapter uses a discrete queue model so order is deterministic and CI-stable.

The third comparison runs 2 s of work as 400 chunks of 5 ms and changes only how the loop gets from one chunk to the next. A synchronous loop and a loop that awaits a resolved promise between chunks behave the same: one task plus a microtask checkpoint, so the page painted 1 frame and a click waited 2000 ms. Awaiting is not yielding. `setTimeout(0)` between chunks painted 216 frames and kept every click wait at 5 ms or less, but took 3572 ms, because the HTML spec clamps timers nested more than five deep to at least 4 ms. Posting to a `MessageChannel` has no clamp: 121 frames in 2000 ms. Chapter 05 goes further with `scheduler.yield()`.

Synchronous code runs to completion on the call stack; only when the stack is empty does the loop drain every microtask and then take the next task, which is why an endless microtask chain starves rendering.

## The code

- [`runEventLoopModel`](event-loop.ts): script ops → observed label order
- [`classicOrder`](event-loop.ts): sync / Promise.then / timeout(0) helper

## Run it

```bash
npx tsx chapters/part-01/02-event-loop/demo.ts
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
[3/3] 2 s of work in 400 chunks of 5 ms: how the loop yields between them
between chunks                     total ms  frames painted  worst wait for a click (ms)
---------------------------------  --------  --------------  ---------------------------
one synchronous loop               2000      1               2000
await between chunks (microtasks)  2000      1               2000
setTimeout(0) between chunks       3572      216             5
MessageChannel between chunks      2000      121             5

RESULT: classic order: sync → promise-then → timeout-0.
        Microtasks drain before the next macrotask; timeout(0) is not 'immediately'.
        a synchronous loop and awaiting between chunks both painted 1 frame and made a click wait 2000 ms; setTimeout(0) painted 216 frames but took 3572 ms because nested timers are clamped to 4 ms; MessageChannel painted 121 in 2000 ms.
```
<!-- demo-output:end -->

**Experiment:** Add another `{ kind: "promise", label: "micro-3" }` in `demo.ts`. Guess where it lands relative to `timeout-A`.

## Trade-offs

| | Microtasks | Macrotasks (`setTimeout`) |
|---|---|---|
| Timing | After current task, before next timer | Scheduled delay; 4 ms minimum once nested more than five deep |
| Risk | Infinite chain starves rendering | Does not wait for the next frame; use rAF for paint-aligned work |
| Fit | Promise/`async` continuations | Yielding to allow input/paint between chunks |

Yielding is a choice of macrotask source: `await` on an already-resolved promise never lets the browser paint or handle input, timers pay the nesting clamp, and a message channel or `scheduler.postTask` gives a fresh task without it.

**Model limits:** a discrete queue of tasks, microtasks and one render step; it omits task sources and their priorities, `requestAnimationFrame` timing, idle callbacks and real rendering cost; the chunking comparison models only the 4 ms nesting clamp, paints at the first task boundary after each 16.7 ms vsync, and gives painting itself no cost.

## How it's done in production

- HTML Living Standard [event loop](https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model)
- Jake Archibald [In the loop](https://www.youtube.com/watch?v=cCOL7MC4Pl0)
- Chrome DevTools [Performance panel reference](https://developer.chrome.com/docs/devtools/performance/reference#flame-chart): long tasks on the Main track get a red triangle, with the part over 50 ms shaded red
- MDN [JavaScript execution model](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model#job_queue_and_event_loop): the job queue and event loop this chapter simulates
- MDN [Using microtasks](https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide): when `queueMicrotask` beats a timer

## Interview angle

1. In what order do `setTimeout(0)`, `Promise.then` and sync code run? *Hint:* Sync code finishes, then every microtask drains, then the next timer task: sync → promise-then → timeout-0. *Follow-up:* Where does `queueMicrotask` fit?
2. Does `await` inside a loop let the browser paint? *Hint:* Not when the awaited promise is already resolved: awaiting between 400 chunks still painted 1 frame and made a click wait 2000 ms, the same as a synchronous loop. *Follow-up:* What would you await instead to yield?
3. Why did `setTimeout(0)` between chunks make the work take 3572 ms instead of 2000? *Hint:* Browsers clamp timers nested more than five deep to at least 4 ms, so 393 gaps each cost 4 ms. *Follow-up:* Which scheduling API avoids the clamp?
4. Why did MessageChannel paint fewer frames than setTimeout yet finish sooner? *Hint:* With no clamp, the 2 s of work finished in 2000 ms with 121 frames; setTimeout spread it over 3572 ms and 216 frames. *Follow-up:* When would the slower finish be acceptable?
5. What is a rendering opportunity in the HTML event loop? *Hint:* A point between tasks where the browser may update rendering, roughly once per 16.7 ms at 60 Hz; microtask checkpoints are not one. *Follow-up:* Which callbacks run inside the rendering step?
6. What happens if a microtask keeps scheduling another microtask? *Hint:* The microtask queue never empties, so timers, input and rendering never run and the tab freezes. *Follow-up:* How does the starvation guard in challenge 2 detect it?
7. How would you explain jank from a long synchronous `JSON.parse`? *Hint:* The parse runs inside one task and cannot be interrupted, so input and paint wait until it ends. *Follow-up:* How would you split or move that parse?
8. Why is `setTimeout(fn, 0)` not "next frame"? *Hint:* It queues a timer task unrelated to the frame schedule; `requestAnimationFrame` runs just before the next paint. *Follow-up:* When would you choose rAF over setTimeout for an animation?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/02-event-loop).

## Go further

- `requestAnimationFrame` vs timeout vs microtasks
- [Chapter 05](../05-long-tasks-and-yield/) (long tasks): yielding between macrotasks
- [Chapter 07](../../part-02/07-request-waterfalls/): Promise scheduling and fetch timing
