# 27 · Web Workers

> Level: L4 · Part 6 · Builds on: 05

> A worker pool: main-thread blocked milliseconds with and without a worker.

## The problem

Parsing a 5 MB JSON payload, decoding images or sorting a large table on the main thread blocks input and rendering for hundreds of milliseconds. A Web Worker runs script on another thread, so the page stays responsive, but it talks to the main thread only by messages. Each message copies its payload by structured clone unless the data is transferred, so a worker is not free.

## How it works

![Diagram](../assets/27-web-workers.svg)

`createWorkerPool({ size, postMessageMs })` queues `Job`s that carry a simulated CPU cost (`mainBlockedMs`), a `payloadBytes` size and an optional `transfer` flag. `enqueue` runs a job on a pooled worker and charges the main thread only the `postMessage` overhead, with at most `size` jobs running at once. `runOnMain` charges the full cost to the main thread, and `totalMainBlockedMs` sums what the UI thread paid. In the demo the same 5 MB parse blocks the main thread for 220 ms locally and 2 ms through the pool.

## The code

- [`createWorkerPool`](web-workers.ts)

## Run it

```bash
npx tsx 27-web-workers/demo.ts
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
[3/3] What the numbers mean
  Move CPU-heavy work off the main thread when postMessage cost << work.

RESULT: main blocked 220ms; worker main blocked 2ms.
        Same 5MB parse job — worker keeps the UI thread near zero.
```
<!-- demo-output:end -->

## Trade-offs

Workers remove long tasks from the main thread, but messages cost serialization time and memory, workers cannot touch the DOM, and each one has startup cost. Small jobs lose to postMessage overhead, and large payloads should be transferred rather than cloned. Yielding in chunks (chapter 05) keeps everything on one thread and is simpler when the work needs the DOM or is only slightly too long.

**Model limits:** fixed costs per job and per message; it omits structured clone cost that grows with payload shape, worker start-up time and contention for CPU cores.

## How it's done in production

- MDN [Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers): dedicated workers, messaging and termination
- MDN [Structured clone algorithm](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm): what is copied, what throws, what can be transferred
- MDN [`SharedWorker`](https://developer.mozilla.org/en-US/docs/Web/API/SharedWorker): one worker serving several tabs, the first challenge
- MDN [`OffscreenCanvas`](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas): drawing from a worker
- web.dev [Use web workers to run JavaScript off the browser's main thread](https://web.dev/articles/off-main-thread): when it pays off

## Interview angle

1. What work belongs in a Web Worker, and what does not? *Hint:* Pure CPU work such as parsing, decoding and sorting belongs in a worker, while anything needing the DOM, or tiny work, does not. *Follow-up:* Which task in your own app would you move first?
2. How do structured clone and transferable objects differ in cost? *Hint:* Structured clone copies the whole payload in time proportional to its size, while transferring an ArrayBuffer moves ownership in near-constant time. *Follow-up:* When is cloning still acceptable?
3. How would you design a worker pool for image decode jobs? *Hint:* Size the pool near the core count, queue jobs, transfer buffers and reuse workers so startup cost is paid once. *Follow-up:* How many workers would you start on a 4-core phone?
4. How do you cancel a running worker job? *Hint:* Send a cancel message that the worker checks between chunks, or terminate the worker and respawn it for a hard stop. *Follow-up:* What happens to results that arrive after the cancel?
5. When would you use a SharedWorker instead of a dedicated worker? *Hint:* When several tabs or iframes must share one connection or cache, since a SharedWorker serves all of them from one thread. *Follow-up:* What is the browser support caveat?
6. Where does OffscreenCanvas fit with workers? *Hint:* A worker can draw to a transferred OffscreenCanvas, keeping heavy rendering off the main thread. *Follow-up:* What does the main thread still own?
7. How do you debug worker performance? *Hint:* Use the Performance panel's worker tracks and measure message size, queue wait and main-thread blocked time. *Follow-up:* Which demo number shows the main-thread win?
8. How do you decide between yielding and moving work to a worker? *Hint:* Yield when the work is short and needs the DOM, and use a worker when it is long, pure CPU and its payload can be transferred cheaply. *Follow-up:* What overhead does the pool add that yielding avoids?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/27-web-workers).

## Go further

- [Chapter 05](../05-long-tasks-and-yield/) (long tasks and yield): chunking and yielding as the alternative
- [Chapter 20](../20-web-vitals/) (web vitals): how long tasks show up in INP
- [Chapter 38](../38-canvas-virtual-grid/) (canvas virtual grid): OffscreenCanvas is the natural next step for drawing
- RPC wrappers that hide postMessage still pay the same clone and transfer costs
