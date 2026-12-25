# 05 · Long Tasks & Yield

> Level: L3 · Part 1 · Builds on: 02

> One 10k-item sync loop blocks input; chunking with a budget creates yield opportunities.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/05-long-tasks-and-yield/). Bug cases on this topic: [INP and the 200ms Long Task](https://frontendcasebook.com/inp-long-tasks/).
<!-- casebook:end -->

## The problem

A main-thread task longer than 50 ms is a **long task**. During it, clicks and keypresses wait, and Interaction to Next Paint (INP) gets worse. Teams often `JSON.parse` multi‑MB payloads or sort huge arrays in one shot, then wonder why the UI feels frozen after fetch resolves.

## How it works

![Diagram: long task, then yield, then frames](diagram.svg)

- **`processAll`**: visit every item synchronously; `yields = 0`; one huge task span.
- **`processChunked`**: process until `budgetMs` is spent, then `await yieldFn()` (a macrotask via the injectable clock). Each item still runs exactly once.

Demos use `fakeClock` so spans are exact milliseconds of simulated work, not wall noise.

The third comparison asks how big each chunk should be. `budgetTradeoff` runs 10 s of work and charges 0.5 ms at every yield for the browser's own tasks. A 2 ms budget kept every click within 2 ms but yielded 4999 times and stretched the work to 12499.5 ms. An 8 ms budget yielded 1249 times for 10624.5 ms, with clicks waiting 8 ms at worst and 3.8 on average. A 50 ms budget, the long-task threshold, cost almost nothing extra (10099.5 ms) but let a click wait 50 ms, a quarter of the 200 ms "good" INP threshold before any handler or paint runs. A 500 ms budget is barely chunking at all.

Visual updates belong in `requestAnimationFrame`, which runs just before the next paint; yielding between chunks is for splitting work that does not need to land in a specific frame.

## The code

- [`processAll`](long-tasks-and-yield.ts) / [`processChunked`](long-tasks-and-yield.ts)
- [`clockYield`](long-tasks-and-yield.ts): `setTimeout(0)` on the injected clock

## Run it

```bash
npx tsx chapters/part-01/05-long-tasks-and-yield/demo.ts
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
[3/3] Choosing the chunk budget for 10 s of work, with 0.5 ms of other work at each yield
budget ms  yields  total ms  worst click wait ms  mean click wait ms
---------  ------  --------  -------------------  ------------------
2          4999    12499.5   2                    0.8
8          1249    10624.5   8                    3.8
50         199     10099.5   50                   24.8
500        19      10009.5   500                  249.8

RESULT: processAll max span 10000 ms (0 yields); chunked max span 8 ms (1249 yields).
        10000 items: chunking trades a little overhead for responsiveness.
        budget 2 ms: 4999 yields, 12499.5 ms in total, clicks wait 2 ms at worst; 8 ms: 10624.5 ms and 8; 50 ms: 10099.5 and 50; 500 ms: 10009.5 and 500.
```
<!-- demo-output:end -->

**Experiment:** Raise budget to 50 ms. How do yields and max span change?

## Trade-offs

| | One long task | Chunk + yield | Web Worker |
|---|---|---|---|
| Latency to finish | Lowest overhead | Slightly higher | Transfer/serialization cost |
| Input during work | Blocked | Can run between chunks | Main thread free |
| Fit | Tiny sync work | Medium CPU on UI thread | Heavy CPU / large parse |

A budget of half to one 60 Hz frame (8 to 16 ms) keeps input responsive for a few percent of extra time; shorter budgets mostly pay yield overhead, longer ones spend the INP budget before the handler starts. Prefer `scheduler.yield()`, which resumes ahead of other tasks of the same priority (challenge 1). Chrome 129 and Firefox 142 have it and Safari does not yet, so check `globalThis.scheduler?.yield` and fall back to `setTimeout(0)`.

**Model limits:** simulated work on a fake clock in fixed units; it omits the browser's own tasks between chunks, when input actually arrives, scheduler priorities; the budget comparison charges a flat 0.5 ms per yield and spreads clicks evenly over the run.

## How it's done in production

- [Long Tasks API](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceLongTaskTiming) / INP on web.dev
- `scheduler.yield` (Chrome 129, Firefox 142, not yet Safari) and cooperative scheduling
- Framework concurrent features, such as React transitions, answer the same need to yield
- web.dev [Interaction to Next Paint](https://web.dev/articles/inp): the field metric long tasks degrade
- web.dev [Optimize long tasks](https://web.dev/articles/optimize-long-tasks): break up, yield, prioritise
- MDN [`scheduler.yield()`](https://developer.mozilla.org/en-US/docs/Web/API/Scheduler/yield): the native yield this chapter models

## Interview angle

1. What is a long task, and why does 50 ms matter? *Hint:* A task over 50 ms; processing 10000 items in one task held the thread for 10000 ms, so every click in that time waited. *Follow-up:* How does that relate to INP's 200 ms target?
2. How do you break a long loop without a Web Worker? *Hint:* Process under a time budget and yield between chunks: an 8 ms budget gave 1249 yields and a longest span of 8 ms. *Follow-up:* What must stay true about each item while you chunk?
3. How do you choose the chunk budget? *Hint:* 2 ms kept clicks within 2 ms but stretched 10 s of work to 12499.5 ms; 8 ms cost 10624.5 ms; 50 ms let clicks wait 50 ms. *Follow-up:* How would the answer change on a low-end phone?
4. Why is yielding not free? *Hint:* Each yield lets other tasks run and pays a task switch; at 0.5 ms each, 4999 yields added 2499.5 ms. *Follow-up:* How would you measure yield overhead on a real device?
5. How does `scheduler.yield()` differ from `setTimeout(0)`? *Hint:* Its continuation runs ahead of queued tasks of the same priority, so chunked work is not pushed behind unrelated timers; setTimeout goes to the back of the queue. *Follow-up:* What do you do in browsers without it?
6. When should work move to a Web Worker instead? *Hint:* When it is long, pure CPU and needs no DOM, so even an 8 ms budget would still cost 10 s of main-thread time. *Follow-up:* What does postMessage cost for a large result?
7. How would you schedule optional work around input? *Hint:* Schedule input-response work at user-blocking priority and optional work at background priority so it can wait. *Follow-up:* How does `scheduler.postTask` express those priorities?
8. How do you test that chunking keeps input responsive? *Hint:* Run the model on a fake clock and assert the longest span between yields stays under budget and every item runs once. *Follow-up:* Which demo number proves it: max span or yield count?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-01/05-long-tasks-and-yield).

## Go further

- [Chapter 02](../02-event-loop/) event loop: yields are macrotask boundaries
- [Chapter 27](../../part-06/27-web-workers/) web workers for off-main-thread CPU
