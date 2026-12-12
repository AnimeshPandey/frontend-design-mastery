# 08 · Abort, Races & Stale

> Level: L3 · Part 2 · Builds on: 02, 07

> Latest-wins fetching: abort the old query; never paint a stale response.

## The problem

Typeahead fires `/search?q=a` then `/search?q=ab`. The slow "a" response returns last and overwrites the UI. Ignoring `AbortSignal` also leaves `inFlight` counters and spinners wrong. Under real latency, races are the normal case.

## How it works

![Diagram](../assets/08-abort-races-and-stale.svg)

`LatestOnlyFetcher`:

1. Each `search` bumps a generation and aborts the previous `AbortController`.
2. When a response arrives, apply it only if `gen === currentGeneration`.
3. `abort()` cancels the in-flight request and clears local in-flight bookkeeping.

Demo uses `lib/fake-network` + `fakeClock` so aborts and latency are deterministic.

Aborting is safe for reads. An aborted write may still have reached the server, so retry only idempotent requests, or send an idempotency key the server uses to drop duplicates.

Two newer APIs replace most hand-written timers. `AbortSignal.timeout(ms)` gives a request a deadline and rejects it with a `TimeoutError`, and `AbortSignal.any([a, b])` combines a user's cancel with that deadline into one signal. Treat an `AbortError` from a cancelled request as expected and keep it out of error reporting, or every fast typist shows up as a failure on the dashboard.

## The code

- [`LatestOnlyFetcher`](abort-races-and-stale.ts) / [`createRaceSafeSearch`](abort-races-and-stale.ts)

## Run it

```bash
npx tsx 08-abort-races-and-stale/demo.ts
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
[3/3] What the numbers mean
  Out-of-order fetches corrupt typeahead unless you abort or ignore stale.

RESULT: view="ab"; aborted 1; inFlight after abort=0.
        LatestOnlyFetcher: stale ignored; abort clears in-flight.
```
<!-- demo-output:end -->

**Experiment:** Flip latencies (fast early, slow late). Does the view still stay on the latest query?

## Trade-offs

| Strategy | Pros | Cons |
|---|---|---|
| Abort old | Frees network; clear inFlight | Server may still work; need AbortError handling |
| Ignore stale (no abort) | Simple | Wastes bandwidth; harder loading states |
| Dedupe same key | Fewer identical GETs | Different from latest-wins on changing queries |

**Model limits:** fixed latencies on a fake network; it omits partial responses, servers that keep working after the client aborts, and retries.

## How it's done in production

- [AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController) on `fetch`
- TanStack Query / SWR cancellation patterns
- Pair with chapter 01 debounce on the input side
- MDN [`AbortSignal`](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal): `abort()`, `timeout()` and `any()`
- TanStack Query [query cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation): a production take on latest-wins
- MDN [Using the Fetch API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch): how `fetch` consumes the signal

## Interview angle

1. The user types fast and responses return out of order. What breaks? *Hint:* An older slow response can arrive last and overwrite the newer result, so the UI shows data for a query the user already replaced. *Follow-up:* Two fixes.
2. If you implement latest-wins without AbortController, what gets worse? *Hint:* Tag each request with a generation id and ignore stale responses; the network work still completes, wasting bandwidth and server load. *Follow-up:* How does the in-flight count differ between ignoring and aborting?
3. When do you abort vs ignore? *Hint:* Abort when the request is expensive and its result is useless; ignore when you cannot cancel or still want to cache the response. *Follow-up:* Which would you choose for a mutation, and why?
4. How do you dedupe identical in-flight GETs? *Hint:* Key requests by method and URL and share one promise among callers until it settles, then clear the entry. *Follow-up:* What happens to the shared request if one caller aborts?
5. How should retries interact with aborted signals? *Hint:* Check signal.aborted before every retry and never retry after an abort, or you resurrect work the user cancelled. *Follow-up:* How do you keep retry backoff itself cancellable?
6. What can go wrong when confirming optimistic updates under races? *Hint:* A late confirm for an older mutation can overwrite newer state, so confirms must be matched by operation id and ordering. *Follow-up:* How does chapter 10's queue handle that?
7. How do you test races with a fake clock/network? *Hint:* Script latencies so an early request resolves last, advance the fake clock and assert the view matches only the newest query. *Follow-up:* How do you assert that aborted requests release their in-flight slots?
8. Where do races hide besides fetch (IndexedDB, postMessage)? *Hint:* Any async API with out-of-order completion, such as IndexedDB, postMessage replies and timers, needs the same ownership check. *Follow-up:* How would you version a postMessage reply to detect a stale answer?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/08-abort-races-and-stale).

## Go further

- [Chapter 13](../13-typeahead/) typeahead composes debounce + abort + cache
- [Chapter 10](../10-optimistic-ui/) optimistic UI also needs generation-safe confirms
