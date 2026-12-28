# 153 · Concurrency Limits and Retries

> Level: L5 · Part 28 · Builds on: 152

## The problem

A screen has to upload 500 files or load 200 rows of detail. `Promise.all` over `map` starts every one at once, and the server answers some with errors. The next idea is to send them in groups of four, which keeps the limit and wastes time: each group waits for its slowest member. In the demo, fixed batches finish at 80 ms where a pool with the same limit finishes at 50 ms. Then the failures are retried after exactly one second, and all 100 clients that failed together come back together.

## How it works

![Diagram: task list, then limited pool, then retry with jitter](diagram.svg)

A combinator cannot limit anything, because the promises it receives are already running. A limit has to sit where the work starts, so the function takes the items and a task that creates the promise.

A pool is a few workers sharing one cursor. Each worker takes the next index, awaits the task, writes the result into that index and takes another. JavaScript runs one callback at a time, so `next++` needs no lock. There are never more tasks in flight than there are workers. When a task fails, a flag stops the workers from taking more. The ones already running finish, because nothing here can stop them.

Retrying has its own two rules. Wait longer after each failure, doubling up to a cap, so a struggling service gets room. Then pick a random point under that ceiling, which spreads clients that failed at the same moment. With 100 clients and a 1,000 ms base, and time cut into slices of 100 ms, the busiest slice holds 100 retries without randomness and 12 with it.

Not every failure should be retried. A request the server calls invalid will be invalid again, so `shouldRetry` decides. Writes need more care: repeating one is safe only if the server can recognise the repeat.

Time is an argument here. The demo and tests pass a virtual clock, so the numbers are the same on every machine, and production code passes a real `sleep`.

### The follow-up: cancel during a wait

`retry` checks the signal before each attempt, which does not end a wait that has started. Pass a `sleep` that also listens for the abort, with [`abortable`](concurrency-limits-and-retries.ts):

```ts
retry(task, { ...options, signal, sleep: (ms) => abortable(sleep(ms), signal) });
```

The promise rejects at once. The timer underneath still fires later with nobody listening. To stop the timer too, write a `sleep` that takes the signal and clears it.

## The code

- [`mapInBatches` and `mapLimit`](concurrency-limits-and-retries.ts): groups against a pool
- [`backoffDelay` and `retry`](concurrency-limits-and-retries.ts): full jitter, a retry test and an abort signal
- [`createClock`](concurrency-limits-and-retries.ts): virtual time

## Run it

```bash
npx tsx chapters/part-28/153-concurrency-limits-and-retries/demo.ts
npx vitest run 153-concurrency
```

<!-- demo-output:start -->
```text
MODEL: eight requests, two of them slow, then 100 clients that failed together
[1/2] At most how many at once, and when the last one finishes (ms)
strategy      in flight  done at
------------  ---------  -------
all at once   8          40     
batches of 4  4          80     
pool of 4     4          50     
[2/2] First retry of 100 clients, base wait 1,000 ms
wait before retrying       most retries in one 100 ms slice
-------------------------  --------------------------------
exactly the backoff        100                             
random, up to the backoff  12                              

RESULT: at a limit of 4 the pool finished at 50 ms and fixed batches at 80 ms.
        jitter cut the busiest retry window from 100 requests to 12.
```
<!-- demo-output:end -->

## Trade-offs

A low limit protects the service and makes the user wait. The right number depends on the server, the connection and how heavy each task is, so measure instead of guessing. Retries turn a short fault into a success and turn a long outage into extra load. Cap the attempts, and give the whole operation a time budget so a user is not left waiting through every backoff. Retrying at several layers multiplies the attempts, so pick one layer.

**Model limits:** the virtual clock runs timers only, so it says nothing about real network time. `retry` checks the signal before each attempt and does not wake a sleep that has already started. It ignores a `Retry-After` header, which a real client should respect.

## How it's done in production

- AWS Architecture Blog, [Exponential Backoff And Jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/): compares the jitter strategies, including full jitter
- Google, Site Reliability Engineering, [Addressing Cascading Failures](https://sre.google/sre-book/addressing-cascading-failures/): retry limits, retry budgets and layered retries
- MDN, [`AbortSignal`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal): `timeout`, `any` and `throwIfAborted`
- HTTP Semantics, [`Retry-After`](https://www.rfc-editor.org/rfc/rfc9110#field.retry-after): how a server asks a client to wait

## Interview angle

1. Run 100 tasks with at most 4 at once. *Hint:* Workers that share a cursor. *Follow-up:* How do results keep input order?
2. Why are fixed batches slower? *Hint:* A free slot stays empty until the slowest task ends. *Follow-up:* When would batches still be right?
3. One task fails. What should the pool do? *Hint:* Decide between stopping and collecting every outcome. *Follow-up:* How do you stop the ones already running?
4. Why add randomness to a retry delay? *Hint:* Clients that failed together retry together. *Follow-up:* What does the cap protect?
5. Which errors do you retry? *Hint:* The ones that might succeed next time. *Follow-up:* What about a request that changes data?
6. How do you keep retries from making an outage worse? *Hint:* Limit attempts and the total share of retried requests. *Follow-up:* What happens when three layers each try three times?
7. The user leaves the page mid retry. What should happen? *Hint:* Pass an abort signal through. *Follow-up:* Does it end a wait already in progress?
8. How do you test timing code without slow tests? *Hint:* Make the clock an argument. *Follow-up:* What would such a test miss?

## Red flags

- `Promise.all` over a list of unknown length that starts requests
- Retrying at a fixed interval
- Retrying forever, or retrying errors that cannot succeed
- Repeating a write with no way to recognise the repeat
- A limit applied after the promises were created

## Challenges

1. **`mapLimitSettled`**: the same pool, but every item runs and each outcome is reported in input order.
2. **`retryWithin`**: retry until a time budget is used up, never starting a wait that would end after it.

```bash
npx vitest run --config vitest.challenges.config.ts 153-concurrency
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-28/153-concurrency-limits-and-retries).

## Go further

- [Chapter 152](../152-promise-combinators/) (combinators): what watching promises can and cannot do
- [Chapter 154](../154-event-emitters/) (emitters): another primitive that goes wrong while it is running
