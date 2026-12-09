# 08 · Abort, Races & Stale

> Latest-wins fetching: abort the old query; never paint a stale response.

## The problem

Typeahead fires `/search?q=a` then `/search?q=ab`. The slow “a” response returns last and overwrites the UI. Ignoring `AbortSignal` also leaves `inFlight` counters and spinners wrong. Races are not rare — they are the default under latency.

## How it works

![Diagram](../assets/08-abort-races-and-stale.svg)

`LatestOnlyFetcher`:

1. Each `search` bumps a generation and aborts the previous `AbortController`.
2. When a response arrives, apply it only if `gen === currentGeneration`.
3. `abort()` cancels the in-flight request and clears local in-flight bookkeeping.

Demo uses `lib/fake-network` + `fakeClock` so aborts and latency are deterministic.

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

## How it's done in production

- [AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController) on `fetch`
- TanStack Query / SWR cancellation patterns
- Pair with chapter 01 debounce on the input side

## Interview angle

1. User types fast; responses return out of order — what breaks? *Follow-up:* Two fixes.
2. Implement latest-wins without AbortController — what’s worse?
3. When do you abort vs ignore?
4. How do you dedupe identical in-flight GETs?
5. How should retries interact with aborted signals?
6. Race-safe optimistic update confirm — pitfalls?
7. How do you test races with a fake clock/network?
8. Where do races hide besides fetch (IndexedDB, postMessage)?

## Red flags

- Ignoring out-of-order fetch responses
- Showing a spinner forever after abort
- Retrying after the user navigated away / aborted

## Challenges

1. **`DedupedFetcher`** — per-key in-flight de-dupe.
2. **`fetchWithRetry`** — retry only if not aborted.

```bash
npx vitest run --config vitest.challenges.config.ts 08-abort-races-and-stale
```

## Go further

- Chapter 13 typeahead composes debounce + abort + cache
- Chapter 10 optimistic UI also needs generation-safe confirms
