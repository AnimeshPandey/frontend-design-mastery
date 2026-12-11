# Design 01 · Typeahead

> Composes chapters (01 debounce, 13 typeahead with its latest-wins guard) into one interview-shaped product surface.

## The problem

You need a small runnable system that cites chapter demos by number. It is plain TypeScript, with no framework.

## How it is composed

01 debounce (the naive path, abort off) and 13 typeahead (debounce + latest-wins + cache, abort on).

Pairs with [interview 01](../../interviews/01-typeahead.md).

## Run it

```bash
npx tsx designs/01-typeahead/demo.ts
npx vitest run designs/01-typeahead
```

<!-- demo-output:start -->
```text
SIMULATION: Design 01 typeahead (compose 01+13)
[A] baseline type stars @100ms/key, debounce 200, latency 80
  requests=1 cacheHits=0 last=stars stale=0
[B] abort OFF — early sta slow, stars fast
  stalePaints=4 last=sta
[C] abort ON — same latencies
  stalePaints=0 last=stars
[D] cache — retype star after sta
  requests=4 cacheHits=2

RESULT: A requests=1 last=stars stale=0; B stalePaints=4; C stalePaints=0; D cacheHits=2.
```
<!-- demo-output:end -->

## Trade-offs

Headless deterministic models beat pixel UI for interview prep. Interactive HTML is optional sugar and is not required to prove the RESULT.

## Challenges

None on `main`. Implement product variants in your own branch after the paired mock.
