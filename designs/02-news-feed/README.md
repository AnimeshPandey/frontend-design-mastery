# Design 02 · News feed

> Composes chapters (09 normalized cache, 11 virtualization, 12 infinite scroll, 10 optimistic UI) into one interview-shaped product surface.

## The problem

You need a small runnable system that cites chapter demos by number. It is plain TypeScript, with no framework.

## How it is composed

09 normalized cache, 11 virtualization, 12 infinite scroll, 10 optimistic UI.

Pairs with [interview 02](../../interviews/02-news-feed.md).

## Run it

```bash
npx tsx designs/02-news-feed/demo.ts
npx vitest run designs/02-news-feed
```

<!-- demo-output:start -->
```text
SIMULATION: Design 02 news feed (09+11+12+10)
[A] after first page, mid-ish scroll window nodes=15
[B] pages loaded=6 unique=6 items=120
[C] optimistic like=true after fail rollback liked=false
[D] author rename → Ada Lovelace

RESULT: virtualized nodes=18 (cap << 10000); pages unique=6; like rollback liked=false; author=Ada Lovelace.
```
<!-- demo-output:end -->

## Trade-offs

Headless deterministic models beat pixel UI for interview prep. Interactive HTML is optional sugar and is not required to prove the RESULT.

## Challenges

None on `main`. Implement product variants in your own branch after the paired mock.
