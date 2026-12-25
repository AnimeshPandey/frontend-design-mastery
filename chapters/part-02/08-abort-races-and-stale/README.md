# 08 · Abort, Races & Stale

> Level: L3 · Part 2 · Builds on: 02, 07

> Latest-wins fetching: abort the old query; never paint a stale response.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/08-abort-races-and-stale/). Bug cases on this topic: [Ghost Updates and Race Conditions](https://frontendcasebook.com/abort-controller-ghost-updates/), [fetch + AbortController: Cancel Ghost Requests](https://frontendcasebook.com/fetch-race-abort/).
<!-- casebook:end -->

## The problem

Typeahead fires `/search?q=a` then `/search?q=ab`. The slow "a" response returns last and overwrites the UI. Ignoring `AbortSignal` also leaves `inFlight` counters and spinners wrong. Under real latency, races are the normal case.

## How it works

![Diagram: q1, then abort, then latest](diagram.svg)

`LatestOnlyFetcher`:

1. Each `search` bumps a generation and aborts the previous `AbortController`.
2. When a response arrives, apply it only if `gen === currentGeneration`.
3. `abort()` cancels the in-flight request; once it rejects, the local in-flight count drops to 0.

Demo uses `lib/fake-network` + `fakeClock` so aborts and latency are deterministic.

The third comparison replays 500 search sessions. `typingSessions` gives each 5 to 15 keystrokes spaced 40 ms plus a random gap averaging 110 ms, and responses that take 60 ms plus a random delay averaging 120 ms, with 5% taking an extra 800 ms. Applying every response showed 2748 stale results, and 183 of the 500 sessions ended on results for a query the user had already replaced. Ignoring older responses fixed both, yet all 4901 requests still downloaded. Aborting the previous request cut downloads to 2153, while the server still ran 4888 queries, because most requests had reached it before the next key arrived. A 150 ms debounce in front cut server queries to 2108: aborting saves bandwidth, debouncing saves server work.

Aborting is safe for reads. An aborted write may still have reached the server, so retry only idempotent requests, or send an idempotency key the server uses to drop duplicates.

Two later additions to `AbortSignal`, both Baseline since 2024, replace most hand-written timers. `AbortSignal.timeout(ms)` gives a request a deadline and rejects it with a `TimeoutError`, and `AbortSignal.any([a, b])` combines a user's cancel with that deadline into one signal. Treat an `AbortError` from a cancelled request as expected and keep it out of error reporting, or every fast typist shows up as a failure on the dashboard.

## The code

- [`LatestOnlyFetcher`](abort-races-and-stale.ts) / [`createRaceSafeSearch`](abort-races-and-stale.ts)

## Run it

```bash
npx tsx chapters/part-02/08-abort-races-and-stale/demo.ts
npx vitest run 08-abort-races-and-stale
```

<!-- demo-output:start -->
```text
SIMULATION: slow query 'a' (300 ms) then newer 'ab' (100 ms)
[1/3] Latest-wins view vs network history
metric                     value
-------------------------  -----
view query                 ab
requests started           2
aborted                    1
completed                  1
inFlight after abort demo  0
[2/3] What changed
  The early response was aborted/ignored; the UI kept the latest query.
  abort() dropped local inFlight to 0 without applying stale data.
[3/3] 500 search sessions with random typing gaps and a slow tail of responses
strategy                                    stale results shown  sessions ending on wrong results  queries run on the server  responses downloaded
------------------------------------------  -------------------  --------------------------------  -------------------------  --------------------
apply every response                        2748                 183                               4901                       4901
latest wins: ignore older responses         0                    0                                 4901                       4901
latest wins and abort the previous request  0                    0                                 4888                       2153
debounce 150 ms, latest wins, abort         0                    0                                 2108                       1850

RESULT: view="ab"; aborted 1; inFlight after abort=0.
        LatestOnlyFetcher: stale ignored; abort clears in-flight.
        applying every response showed 2748 stale results and left 183 of 500 sessions on the wrong query; ignoring older responses fixed both but downloaded 4901; aborting cut downloads to 2153 while the server still ran 4888 queries; a 150 ms debounce cut server queries to 2108.
```
<!-- demo-output:end -->

**Experiment:** Flip latencies (fast early, slow late). Does the view still stay on the latest query?

## Trade-offs

| Strategy | Pros | Cons |
|---|---|---|
| Abort old | Frees network; clear inFlight | Server may still work; need AbortError handling |
| Ignore stale (no abort) | Simple | Wastes bandwidth; harder loading states |
| Dedupe same key | Fewer identical GETs | Different from latest-wins on changing queries |

Latest-wins is the correctness fix; abort and debounce only reduce cost. In the demo an abort almost never reached the server in time to stop the query, so an expensive search endpoint needs a debounce or a server-side limit as well as `AbortController`.

**Model limits:** fixed latencies on a fake network; it omits partial responses and retries. The session comparison counts a query as run once it has been on the wire for 40 ms and draws typing gaps and latencies from simple random distributions.

## How it's done in production

- [AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController) on `fetch`
- TanStack Query aborts an out-of-date query's signal; SWR does not abort, it ignores the older of two requests for the same key ([SWR API: `onDiscarded`](https://swr.vercel.app/docs/api#options))
- Pair with chapter 01 debounce on the input side
- MDN [`AbortSignal`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal): `abort()`, `timeout()` and `any()`
- TanStack Query [query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation): a production take on latest-wins
- MDN [Using the Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch): how `fetch` consumes the signal

## Interview angle

1. The user types fast and responses return out of order. What breaks? *Hint:* An older slow response lands last and overwrites the newer one: applying every response showed 2748 stale results across 500 sessions. *Follow-up:* Which two fixes are there?
2. How do you build latest-wins without `AbortController`? *Hint:* Tag each request with a generation and drop any response that is not the latest: stale results and wrong endings both went to 0. *Follow-up:* What does that still leave on the network?
3. What does aborting the previous request save? *Hint:* Downloads fell from 4901 to 2153, but the server still ran 4888 queries because most had already reached it. *Follow-up:* How could the server learn that the client gave up?
4. Why add a debounce if you already abort? *Hint:* A 150 ms debounce cut server queries from 4888 to 2108 because most keystrokes never send a request. *Follow-up:* What does it cost someone who types one character and waits?
5. How do you dedupe identical in-flight GETs? *Hint:* Key by method and URL and share one promise until it settles, then clear the entry (challenge 1). *Follow-up:* What happens to the shared request if one caller aborts?
6. How should retries interact with aborted signals? *Hint:* Check `signal.aborted` before each retry and never retry after an abort, or you restart work the user cancelled (challenge 2). *Follow-up:* How do you keep the backoff wait itself cancellable?
7. How do you keep cancelled requests out of error reporting? *Hint:* Treat `AbortError` as expected and use `AbortSignal.timeout` for deadlines, so a `TimeoutError` means something real. *Follow-up:* How do you combine a user's cancel and a deadline into one signal?
8. How do you test races deterministically? *Hint:* Script latencies on a fake clock so an early request would resolve last: the demo's 300 ms query for "a" lost to the 100 ms query for "ab". *Follow-up:* How do you assert that an abort released its in-flight slot?

## Red flags

- Ignoring out-of-order fetch responses
- Showing a spinner forever after abort
- Retrying after the user navigated away / aborted
- Treating AbortError as a failure and showing an error toast

## Challenges

1. **`DedupedFetcher`**: per-key in-flight de-dupe.
2. **`fetchWithRetry`**: retry only if not aborted.

```bash
npx vitest run --config vitest.challenges.config.ts 08-abort-races-and-stale
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-02/08-abort-races-and-stale).

## Go further

- [Chapter 13](../../part-03/13-typeahead/) typeahead composes debounce + abort + cache
- [Chapter 10](../10-optimistic-ui/) optimistic UI also needs generation-safe confirms
