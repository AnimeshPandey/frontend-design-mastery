# 13 · Typeahead

> Debounce + abort + cache so keystrokes do not become a request storm.

## The problem

Global search fires on every key. Without control you hammer the API, race responses, and paint **stale** results when a slow older query finishes last. You need debounce (ch 01), AbortSignal cancellation, and a query cache.

## How it works

![Diagram](../assets/13-typeahead.svg)

- **Debounce** — wait for a quiet period before searching.
- **Abort** — cancel the in-flight request when a newer query runs.
- **Cache** — identical queries skip the network.
- **Latest-wins** — only the current generation may paint.

## The code

- [`createTypeahead`](typeahead.ts) — composes [`debounce`](../01-debounce-throttle/debounce-throttle.ts)

## Run it

```bash
npx tsx 13-typeahead/demo.ts
npx vitest run 13-typeahead
```

<!-- demo-output:start -->
```text
SIMULATION: typeahead keystream + backspace into cache
[1/3] Debounce + abort + cache
metric                        value
----------------------------  -----
keystrokes                    6    
network requests              1    
cache hits                    1    
painted results               2    
last query                    react
requests after cached retype  0    
[2/3] What changed
  Debounce collapsed the burst; only the final query hit the network first.
  Re-typing a known query served from cache (0 new requests).
[3/3] What the numbers mean
  Latest-wins abort + cache keep request count far below keystrokes.

RESULT: keystrokes 6; requests 1; cacheHits 1; painted 2.
        Scripted keystream → requests ≪ keys; backspace hits cache; stale results never paint.
```
<!-- demo-output:end -->

## Trade-offs

| | Debounced search | Instant search |
|---|---|---|
| Requests | ≪ keystrokes | ≈ keystrokes |
| Feel | Slight pause | Snappy but costly |
| Stale risk | Needs abort | Still needs abort |

## How it's done in production

- ARIA APG [Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- HTTP cache + memory LRU together
- Reach UI / Radix combobox patterns

## Interview angle

1. Design autocomplete for global search. *Follow-up:* Mobile keyboard.
2. Where do you put caching — HTTP, memory LRU, both?
3. Combobox a11y essentials.
4. How do you avoid XSS in highlights?
5. Ranking: client vs server?
6. Analytics impressions without flooding.
7. Offline / slow-2G behavior.
8. Compose debounce + abort — draw the pipeline.

## Red flags

- Fetch on every keypress
- No AbortSignal
- Painting out-of-order responses
- HTML concatenation for highlights

## Challenges

1. **`createTypeaheadLru`** — bound the cache with LRU eviction.
2. **`highlightRanges`** — safe ranges, not HTML strings.

## Go further

- Chapter 08 abort races
- Chapter 14 listbox keyboard model
