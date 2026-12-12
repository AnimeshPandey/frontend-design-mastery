# 05 · Long Tasks & Yield

> Level: L3 · Part 1 · Builds on: 02

> One 10k-item sync loop blocks input; chunking with a budget creates yield opportunities.

## The problem

A main-thread task longer than ~50 ms is a **long task**. During it, clicks and keypresses wait, and Interaction to Next Paint (INP) gets worse. Teams often `JSON.parse` multi‑MB payloads or sort huge arrays in one shot, then wonder why the UI feels frozen after fetch resolves.

## How it works

![Diagram](../assets/05-long-tasks-and-yield.svg)

- **`processAll`**: visit every item synchronously; `yields = 0`; one huge task span.
- **`processChunked`**: process until `budgetMs` is spent, then `await yieldFn()` (a macrotask via the injectable clock). Each item still runs exactly once.

Demos use `fakeClock` so spans are exact milliseconds of simulated work, not wall noise.

Visual updates belong in `requestAnimationFrame`, which runs just before the next paint; yielding between chunks is for splitting work that does not need to land in a specific frame.

## The code

- [`processAll`](long-tasks-and-yield.ts) / [`processChunked`](long-tasks-and-yield.ts)
- [`clockYield`](long-tasks-and-yield.ts): `setTimeout(0)` on the injected clock

## Run it

```bash
npx tsx 05-long-tasks-and-yield/demo.ts
npx vitest run 05-long-tasks-and-yield
```

<!-- demo-output:start -->
```text
SIMULATION: 10000 items, 1 ms cost each; chunk budget 8 ms
[1/3] One long task vs cooperative chunks
strategy        yields  max task span ms  chunks
--------------  ------  ----------------  ------
processAll      0       10000             1     
processChunked  1249    8                 1250  
[2/3] What changed
  processAll held the thread for the full item count with 0 yields.
  Chunking yielded 1249 times so input could run between slices.
[3/3] What the numbers mean
  Long tasks block input; budgets near a frame (~8–16 ms) keep INP healthier.

RESULT: processAll max span 10000 ms (0 yields); chunked max span 8 ms (1249 yields).
        10000 items: chunking trades a little overhead for responsiveness.
```
<!-- demo-output:end -->

**Experiment:** Raise budget to 50 ms. How do yields and max span change?

## Trade-offs

| | One long task | Chunk + yield | Web Worker |
|---|---|---|---|
| Latency to finish | Lowest overhead | Slightly higher | Transfer/serialization cost |
| Input during work | Blocked | Can run between chunks | Main thread free |
| Fit | Tiny sync work | Medium CPU on UI thread | Heavy CPU / large parse |

**Model limits:** simulated work on a fake clock in fixed units; it omits the browser's own tasks between chunks, when input actually arrives, scheduler priorities and the overhead of each yield.

## How it's done in production

- [Long Tasks API](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming) / INP on web.dev
- `scheduler.yield` (where available) and cooperative scheduling
- Framework concurrent features, such as React transitions, answer the same need to yield
- web.dev [Interaction to Next Paint](https://web.dev/articles/inp): the field metric long tasks degrade
- web.dev [Optimize long tasks](https://web.dev/articles/optimize-long-tasks): break up, yield, prioritise
- MDN [`scheduler.yield()`](https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield): the native yield this chapter models

## Interview angle

1. Define a long task and why 50 ms matters. *Hint:* A task that blocks the main thread for more than 50 ms; beyond that, input and paint wait long enough for users to feel lag. *Follow-up:* Relate to INP.
2. How do you break a 200 ms loop without Workers? *Hint:* Process in chunks under a time budget and yield to the event loop between chunks so input and paint can run. *Follow-up:* How do you choose the time budget per chunk?
3. What are the trade-offs between `requestIdleCallback` and chunking with rAF? *Hint:* Idle callbacks run only when the browser is idle and can be starved, while rAF chunks are frame-aligned and suit visual work. *Follow-up:* Which would you use to flush analytics beacons?
4. When should you move work to a Web Worker instead of yielding? *Hint:* When the work is pure CPU, long, and does not need the DOM, a worker removes it from the main thread entirely. *Follow-up:* What does postMessage cost for a large payload?
5. How would you schedule "nice to have" work vs input handlers? *Hint:* Run input handlers at user-blocking priority and push optional work to idle or background priority so it can be deferred. *Follow-up:* How does scheduler.postTask express those priorities?
6. What is cooperative multitasking in the browser? *Hint:* Tasks must yield voluntarily because the main thread cannot be preempted, so every chunk has to be short. *Follow-up:* What happens when one task refuses to yield?
7. How do frameworks' concurrent features relate to yielding? (conceptual) *Hint:* They slice rendering work into small units and yield between them, the same chunk-and-yield idea applied to rendering. *Follow-up:* Does concurrent rendering remove the need for your own chunking?
8. How do you test that chunking keeps frames available (model)? *Hint:* Run the model on a fake clock and assert the longest span between yields stays under budget while every item is processed once. *Follow-up:* Which demo number proves it, max span or yield count?

## Red flags

- Multi‑MB `JSON.parse` on the main thread without worker/chunk
- Sorting 100k rows in a click handler synchronously
- Yielding so finely that overhead dominates (measure)
- Treating a Web Worker as a free fix without counting the postMessage cost

## Challenges

1. **`processWithSchedulerYield`**: model `scheduler.yield` with priority hints.
2. **`PriorityChunkQueue`**: high-priority chunks before low.

```bash
npx vitest run --config vitest.challenges.config.ts 05-long-tasks-and-yield
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/05-long-tasks-and-yield).

## Go further

- [Chapter 02](../02-event-loop/) event loop: yields are macrotask boundaries
- [Chapter 27](../27-web-workers/) web workers for off-main-thread CPU
