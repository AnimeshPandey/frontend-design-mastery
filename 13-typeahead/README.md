# 13 · Typeahead

> Level: L3 · Part 3 · Builds on: 01, 08

> Debounce + abort + cache so keystrokes do not become a request storm.

## The problem

Global search fires on every key. Without control you hammer the API, race responses, and paint **stale** results when a slow older query finishes last. You need debounce (ch 01), AbortSignal cancellation, and a query cache.

## How it works

![Diagram](../assets/13-typeahead.svg)

- **Debounce**: wait for a quiet period before searching.
- **Abort**: cancel the in-flight request when a newer query runs.
- **Cache**: identical queries skip the network. A cache hit still aborts the in-flight search, so an older, slower response cannot paint over it.
- **Latest-wins**: only the current generation may paint.

Production comboboxes follow the WAI-ARIA combobox pattern: focus stays in the input, `aria-activedescendant` names the highlighted option, and a polite live region announces how many results arrived ([chapter 14](../14-selection-and-focus/)). Input methods for Chinese, Japanese and Korean build a character over several keystrokes, so a search fired between `compositionstart` and `compositionend` sends half-typed text; start the debounce after `compositionend`.

## The code

- [`createTypeahead`](typeahead.ts): composes [`debounce`](../01-debounce-throttle/debounce-throttle.ts)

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

Debounce buys fewer requests at the cost of a short pause before results appear, so shorten it for fast APIs and warm caches. A memory cache saves repeat prefixes but needs a bound, and abort alone does not stop a stale response from painting.

**Model limits:** fixed latencies, an exact-match cache and a scripted key sequence; it omits ranking, reuse of cached prefix results, cache expiry and server rate limits.

## How it's done in production

- ARIA APG [Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- HTTP cache + memory LRU together
- Reach UI / Radix combobox patterns
- MDN [`combobox` role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/combobox_role): the attributes the input and popup must carry
- MDN [`compositionend`](https://developer.mozilla.org/en-US/docs/Web/API/Element/compositionend_event): wait for IME composition before searching

## Interview angle

1. Design autocomplete for global search. *Hint:* Debounce input, abort the in-flight request, cache by query, paint only the latest generation and expose results through an accessible combobox. *Follow-up:* Mobile keyboard.
2. Where do you put caching: the HTTP cache, an in-memory LRU, or both? *Hint:* Use the HTTP cache for cross-session reuse and a small in-memory LRU for instant backspace and retype, which is what the demo's cache hits measure. *Follow-up:* How big should the LRU be, and what evicts first?
3. What are the accessibility essentials of the combobox pattern? *Hint:* An input with role combobox, a listbox popup, aria-expanded, aria-controls and aria-activedescendant, so focus stays in the input. *Follow-up:* How do you announce the result count to screen readers?
4. How do you avoid XSS in highlights? *Hint:* Return highlight ranges as offsets and render text nodes with marks, never concatenate user text into an HTML string. *Follow-up:* Why is escaping the query alone not enough?
5. Should ranking happen on the client or the server? *Hint:* Rank on the server where the full catalogue and signals live, and re-rank on the client only for recents and local boosts. *Follow-up:* What do you do when cached order disagrees with fresh results?
6. How do you record impressions without flooding analytics? *Hint:* Log one impression per settled result set and batch or sample it, instead of firing an event per keystroke. *Follow-up:* How do you attribute a selection to its query and rank?
7. What should typeahead do offline or on slow 2G? *Hint:* Serve cached prefixes, show a clear offline state, lengthen the debounce on slow links and never block typing on the network. *Follow-up:* Would you queue the query to replay on reconnect?
8. Draw the pipeline that composes debounce and abort. *Hint:* Keystroke to debounce to cache lookup, then fetch with an abort signal, then a generation check before paint. *Follow-up:* Where does each of the two chapters guard against a different failure?

## Red flags

- Fetch on every keypress
- No AbortSignal
- Painting out-of-order responses
- HTML concatenation for highlights

## Challenges

1. **`createTypeaheadLru`**: bound the cache with LRU eviction.
2. **`highlightRanges`**: safe ranges, not HTML strings.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/13-typeahead).

## Go further

- [Chapter 08](../08-abort-races-and-stale/) abort races
- [Chapter 14](../14-selection-and-focus/) listbox keyboard model
