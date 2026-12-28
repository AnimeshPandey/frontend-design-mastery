# 152 · Promise Combinators

> Level: L4 · Part 28 · Builds on: 02

## The problem

"Write `Promise.all`" is a common interview question, and the short answer passes the first test you try: call `then` on each input, collect the values, resolve when you have enough. With real requests it breaks. Collecting with `push` returns values in the order they finish, so the profile lands where the order list should be. Writing to `results[i]` and then checking `results.length` resolves as soon as the last index arrives, with holes before it. Both versions never settle for an empty list. In the demo each short answer disagrees with `Promise.all` in 3 of 5 cases.

## How it works

![Diagram: many promises, then combinator, then one answer](diagram.svg)

A combinator takes many promises and returns one. It needs three things: a place for each value, a way to know that all of them arrived, and a rule for failure.

The place is the input's index, not the order of arrival. The way to know is a counter of what is still left, decreased once per value. `results.length` cannot do that job, because assigning to index 2 of an empty array makes its length 3 while two slots are still empty.

The empty list needs its own line. No callback will ever run, so the function has to resolve at once. `Promise.resolve(input)` wraps each input, which lets plain values and other thenables through.

Failure is easy here because a promise settles only once. `all` passes `reject` to every input and the first rejection wins. Later ones are ignored. The other operations keep running: a combinator watches promises and cannot stop the work behind them.

`race` shows the same rule with less code. It passes `resolve` and `reject` to every input, so whatever settles first decides the result. With no inputs nothing decides it, and it stays pending, which is also what `Promise.race([])` does.

The other two built in combinators use the same parts with different rules. `allSettled` records each outcome and never rejects. `any` fulfils with the first success and rejects with an `AggregateError` when every input fails.

### The follow-up: stop the other work

A combinator cannot stop anything, so the work has to accept a signal. [`allOrAbort`](promise-combinators.ts) takes functions instead of promises, hands each one the same `AbortSignal`, and aborts it on the first failure:

```ts
const [user, orders] = await allOrAbort([
  (signal) => fetch("/user", { signal }),
  (signal) => fetch("/orders", { signal }),
]);
```

A task that ignores the signal still runs to the end. `fetch` also fulfils on a 404 or a 500, so throw when `response.ok` is false, or nothing aborts.

## The code

- [`allByPush` and `allByLength`](promise-combinators.ts): the two short answers
- [`all` and `race`](promise-combinators.ts): index for place, counter for completion

## Run it

```bash
npx tsx chapters/part-28/152-promise-combinators/demo.ts
npx vitest run 152-promise
```

<!-- demo-output:start -->
```text
MODEL: three requests, settled in a chosen order
[1/1] What each version hands the caller
case                     push           results.length  count what is left  Promise.all
-----------------------  -------------  --------------  ------------------  -----------
finish in order          [r0 r1 r2]     [r0 r1 r2]      [r0 r1 r2]          [r0 r1 r2] 
first request is slow    [r1 r2 r0]     [hole r1 r2]    [r0 r1 r2]          [r0 r1 r2] 
last request is fastest  [r2 r0 r1]     [hole hole r2]  [r0 r1 r2]          [r0 r1 r2] 
second request fails     rejects r1     rejects r1      rejects r1          rejects r1 
no requests              never settles  never settles   []                  []         

RESULT: against Promise.all, collecting with push is wrong in 3 of 5 cases,
        checking results.length in 3, and counting what is left in 0.
```
<!-- demo-output:end -->

## Trade-offs

`all` gives up everything on one failure, which suits data the screen cannot do without. A dashboard of independent panels wants `allSettled`, so that one broken panel leaves the rest. `any` suits asking several mirrors for the same answer. `race` is often used for timeouts, but the slower work goes on after the timer wins, so pass an `AbortSignal` to the work itself when you can.

All four start nothing. The promises were already running when you passed them in, so `all` over a thousand requests is a thousand requests at once. Limiting that needs a function that creates the promises itself, which is [chapter 153](../153-concurrency-limits-and-retries/).

**Model limits:** `all` here returns arrays of one type, while the built in typing keeps a tuple of mixed types. It reads the whole iterable before subscribing and calls `Promise.resolve` directly, so it does not reproduce how the specification treats subclasses of `Promise` or an iterator that throws halfway.

## How it's done in production

- ECMAScript specification, [`Promise.all`](https://tc39.es/ecma262/multipage/control-abstraction-objects.html#sec-promise.all): the algorithm, with a count of the elements still remaining
- MDN, [`Promise.all()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all): input order, the empty iterable and fail fast
- MDN, [`Promise.any()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/any): the `AggregateError` and the order of its errors

## Interview angle

1. Write `Promise.all` without using it. *Hint:* A slot per index, a counter of what is left, and one line for no inputs. *Follow-up:* What changes to accept any iterable?
2. Why not resolve when `results.length` reaches the input length? *Hint:* Assigning a high index raises the length early. *Follow-up:* Which test would have caught it?
3. One request fails. What happens to the others? *Hint:* The combinator ignores them and they keep running. *Follow-up:* How would you cancel them?
4. When is `allSettled` the better choice? *Hint:* When each result is useful on its own. *Follow-up:* How do you show the failed ones to the user?
5. What happens to `Promise.race([])` over time? *Hint:* No input exists to ever settle it. *Follow-up:* Where could an empty list come from by accident?
6. How does `any` differ from `race`? *Hint:* One waits for a success, the other for the first outcome of either kind. *Follow-up:* What does `any` reject with?
7. Why wrap each input in `Promise.resolve`? *Hint:* The list may hold plain values or thenables. *Follow-up:* Are callbacks run synchronously for a plain value?
8. A page runs `all` over 500 image requests. What is wrong? *Hint:* The requests have already all started. *Follow-up:* Where does a limit have to sit?

## Red flags

- Collecting results with `push`
- Counting completion with `results.length`
- No case for an empty input
- Saying that a rejection cancels the other requests
- A timeout built from `race` that leaves the slow request running

## Challenges

1. **`allSettled`**: report every outcome in input order, with `status` and either `value` or `reason`, and never reject.
2. **`any`**: fulfil with the first success. When every input fails, reject with an `AggregateError` whose errors are in input order.

```bash
npx vitest run --config vitest.challenges.config.ts 152-promise
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-28/152-promise-combinators).

## Go further

- [Chapter 153](../153-concurrency-limits-and-retries/) (limits and retries): starting work instead of only watching it
- [Chapter 02](../../part-01/02-event-loop/) (event loop): why a callback runs when it does
