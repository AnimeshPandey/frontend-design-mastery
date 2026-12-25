# 27 · Web Workers

> Level: L4 · Part 6 · Builds on: 05

> A worker pool: main-thread blocked milliseconds with and without a worker.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/27-web-workers/). Bug cases on this topic: [structuredClone vs JSON in Workers](https://frontendcasebook.com/structured-clone-postmessage/).
<!-- casebook:end -->

## The problem

Parsing a 5 MB JSON payload, decoding images or sorting a large table on the main thread blocks input and rendering for tens or hundreds of milliseconds. A Web Worker runs script on another thread, so the page stays responsive, but apart from a `SharedArrayBuffer` it talks to the main thread only by messages. Each message copies its payload by structured clone unless the data is transferred, so a worker is not free.

## How it works

![Diagram: main, then worker, then unblock](diagram.svg)

`createWorkerPool({ size, postMessageMs })` queues `Job`s that carry a simulated CPU cost (`mainBlockedMs`), a `payloadBytes` size and an optional `transfer` flag. `enqueue` runs a job on a pooled worker and charges the main thread only the `postMessage` overhead, with at most `size` jobs running at once. `runOnMain` charges the full cost to the main thread, and `totalMainBlockedMs` sums what the UI thread paid. In the demo the same 5 MB parse blocks the main thread for 220 ms locally and 2 ms through the pool.

The demo's third section shows that where the data lives matters more than where the code runs. A filter-as-you-type box searches 20 MB of rows over 1079 keystrokes; `keystrokeShares` makes one letter match about half the rows and each further letter about half again. The model charges 20 ms per MB scanned and 10 ms per MB for structured clone on each side of a message. Filtering on the main thread blocked it for 400 ms on every keystroke. Moving the filter to a worker but posting the dataset with every query still blocked the main thread for 235 ms, 200 ms of it serializing 20 MB, and took 869.9 ms to show results, slower than doing nothing. Keeping the dataset in the worker and cloning the matching rows back cut blocking to 35 ms on average, but 281 keystrokes, the short queries that match many rows, still caused a long task. Sending back only the rows the screen shows left the main thread with 0.1 ms per keystroke and no long tasks. The answer still took 400 ms: a worker frees the main thread but does the same work; less work, such as filtering the previous query's matches (chapter 13) or an index, makes the answer faster.

## The code

- [`createWorkerPool`](web-workers.ts)

## Run it

```bash
npx tsx chapters/part-06/27-web-workers/demo.ts
npx vitest run 27-web-workers
```

<!-- demo-output:start -->
```text
SIMULATION: 5MB JSON parse — main thread vs worker pool
[1/3] Main-thread blocked ms
path         mainBlockedMs  completed
-----------  -------------  ---------
main thread  220            1
worker pool  2              1
[2/3] What changed
  Worker path only pays postMessage overhead on the main thread.
  Main path blocks for the full parse cost (220ms model).
[3/3] Filter-as-you-type over 20 MB of rows: 1079 keystrokes, four places for the data
plan                                                         main thread blocked per keystroke ms  keystrokes with a long task  time to results ms
-----------------------------------------------------------  ------------------------------------  ---------------------------  ------------------
filter on the main thread                                    400                                   1079                         400
worker, dataset cloned with every query                      235                                   1079                         869.9
dataset kept in the worker, matching rows cloned back        35                                    281                          469.9
dataset kept in the worker, only the visible rows sent back  0.1                                   0                            400.2

RESULT: main blocked 220ms; worker main blocked 2ms.
        Same 5MB parse job — worker keeps the UI thread near zero.
        1079 keystrokes: main thread 400 ms blocked each; cloning the dataset to a worker 235 ms and 869.9 ms to results; matching rows back 35 ms with 281 long tasks; visible rows only 0.1 ms and 0 long tasks.
```
<!-- demo-output:end -->

## Trade-offs

Workers remove long tasks from the main thread, but messages cost serialization time and memory, workers cannot touch the DOM, and each one has startup cost. Small jobs lose to postMessage overhead, and large payloads should be transferred rather than cloned. Yielding in chunks (chapter 05) keeps everything on one thread and is simpler when the work needs the DOM or is only slightly too long.

Send data to a worker once and keep it there; then send queries in and small answers out. A message that grows with the dataset, in either direction, puts the cost back on the main thread as structured clone time.

**Model limits:** fixed costs per job and per message; it omits worker start-up time and contention for CPU cores. The filter comparison charges a flat rate per MB for scanning and for structured clone, whatever the shape of the rows, and lets each keystroke finish before the next.

## How it's done in production

- MDN [Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers): dedicated workers, messaging and termination
- MDN [Structured clone algorithm](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm): what is copied and what throws
- MDN [Transferable objects](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects): what can be moved instead of copied, such as an `ArrayBuffer`
- MDN [`SharedWorker`](https://developer.mozilla.org/en-US/docs/Web/API/SharedWorker): one worker serving several tabs, the first challenge
- MDN [`OffscreenCanvas`](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas): drawing from a worker
- web.dev [Use web workers to run JavaScript off the browser's main thread](https://web.dev/articles/off-main-thread): when it pays off

## Interview angle

1. What work belongs in a Web Worker, and what does not? *Hint:* Long pure CPU work such as parsing, decoding and filtering; not DOM work or tiny jobs, where `postMessage` overhead wins (the 5 MB parse went from 220 ms to 2 ms of main-thread time). *Follow-up:* Which task in your app would you move first?
2. How do structured clone and transferables differ in cost? *Hint:* Clone copies the payload in time that grows with its size; transferring an `ArrayBuffer` moves ownership in near-constant time. *Follow-up:* When is cloning still acceptable?
3. Why did moving the filter to a worker make it slower? *Hint:* Posting the 20 MB dataset with each query blocked the main thread 235 ms, 200 of them to serialize it, and results took 869.9 ms instead of 400. *Follow-up:* How would you notice this in a profile?
4. Where should a worker's dataset live? *Hint:* In the worker, sent once: with only the visible rows sent back, main-thread blocking fell to 0.1 ms per keystroke and long tasks to 0. *Follow-up:* What does the main thread need to render a row it does not hold?
5. Does a worker make the answer arrive sooner? *Hint:* No: results still took 400 ms, the scan time; the worker only moves the work off the main thread, and an index would make the scan itself faster. *Follow-up:* What would you show the user while the worker scans?
6. How would you size a worker pool for image decoding? *Hint:* Near the core count, with jobs queued, buffers transferred and workers reused so start-up is paid once. *Follow-up:* How many workers on a 4-core phone?
7. How do you cancel a running worker job? *Hint:* Post a cancel message the worker reads when it yields between chunks, or terminate and respawn it for a hard stop (challenge 2). *Follow-up:* What happens to results that arrive after the cancel?
8. When would you use a SharedWorker instead of a dedicated worker? *Hint:* When several tabs must share one connection or cache from one thread (challenge 1). *Follow-up:* What is the browser support caveat?

## Red flags

- Using a worker for tiny jobs where postMessage costs more than the work
- Structured-cloning a huge object graph instead of transferring an ArrayBuffer
- Spawning one worker per task with no pool or size cap
- No way to cancel or time out a job the user has abandoned

## Challenges

1. **`createSharedWorkerHub`**: `connect(id)` returns a port and every client shares one worker, so `workerCount()` stays at 1.
2. **`createCancellablePool`**: `cancel(id)` stops an in-flight job so its result reports `completed: false`.

```bash
npx vitest run --config vitest.challenges.config.ts 27-web-workers
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-06/27-web-workers).

## Go further

- [Chapter 05](../../part-01/05-long-tasks-and-yield/) (long tasks and yield): chunking and yielding as the alternative
- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): how long tasks show up in INP
- [Chapter 38](../../part-11/38-canvas-virtual-grid/) (canvas virtual grid): OffscreenCanvas is the natural next step for drawing
- RPC wrappers that hide postMessage still pay the same clone and transfer costs
