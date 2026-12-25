# 13 · Typeahead

> Level: L3 · Part 3 · Builds on: 01, 08

> Debounce + abort + cache so keystrokes do not become a request storm.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/13-typeahead/).
<!-- casebook:end -->

## The problem

Global search fires on every key. Without control you hammer the API, race responses, and paint **stale** results when a slow older query finishes last. You need debounce (ch 01), AbortSignal cancellation, and a query cache.

## How it works

![Diagram: keys, then debounce, then results](diagram.svg)

- **Debounce**: wait for a quiet period before searching.
- **Abort**: cancel the in-flight request when a newer query runs.
- **Cache**: identical queries skip the network. A cache hit still aborts the in-flight search and bumps the generation, so an older, slower response cannot paint over it.
- **Latest-wins**: only the current generation may paint.

Production comboboxes follow the WAI-ARIA combobox pattern: focus stays in the input and `aria-activedescendant` names the highlighted option ([chapter 14](../14-selection-and-focus/)). The pattern leaves out the result count, so add a polite live region that announces it, a status message in [WCAG's terms](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) ([chapter 21](../../part-04/21-accessible-patterns/)). Input methods for Chinese, Japanese and Korean build a character over several keystrokes, so a search fired between `compositionstart` and `compositionend` sends half-typed text; start the debounce after `compositionend`.

The third comparison asks what to cache. The demo has 200 people search a catalogue of 5,000 product names 10 times each, and `typeName` types each search until the name they want is in the top 3, with a typo and a backspace on 15% of letters. With no cache, 6779 queries made 6779 requests. An exact-match cache answered prefixes retyped after a backspace or searched earlier by the same person, and saved 11%. Also filtering a cached shorter result locally, when that result held every match (10 or fewer), answered 23% without a request: once "abc" has returned all 7 of its names, "abcd" is a filter over those 7. Downloading a 40 KB index of every name once per person cut requests to 200 but moved 8000 KB against 5365.9, because 10 searches did not repay the download.

## The code

- [`createTypeahead`](typeahead.ts): composes [`debounce`](../../part-01/01-debounce-throttle/debounce-throttle.ts)

## Run it

```bash
npx tsx chapters/part-03/13-typeahead/demo.ts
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
[3/3] 200 people, 10 searches each, over 5,000 product names
cache                                                  requests  KB downloaded  queries answered without a request %
-----------------------------------------------------  --------  -------------  ------------------------------------
no cache                                               6779      6642.2         0
exact-match cache                                      6026      5722.8         11
exact match, plus filtering a complete shorter result  5241      5365.9         23
download the 5,000-name index once, search locally     200       8000           97

RESULT: keystrokes 6; requests 1; cacheHits 1; painted 2.
        Scripted keystream → requests ≪ keys; backspace hits cache; stale results never paint.
        6779 queries: no cache 6779 requests; exact-match cache 6026; filtering complete shorter results 5241 (23% answered locally); a downloaded index 200 requests but 8000 KB against 5365.9.
```
<!-- demo-output:end -->

## Trade-offs

| | Debounced search | Instant search |
|---|---|---|
| Requests | ≪ keystrokes | ≈ keystrokes |
| Feel | Slight pause | Snappy but costly |
| Stale risk | Needs abort | Still needs abort |

Debounce buys fewer requests at the cost of a short pause before results appear, so shorten it for fast APIs and warm caches. A memory cache saves repeat prefixes but needs a bound, and abort alone does not stop a stale response from painting.

A local index wins when the catalogue is small and people search often; it loses on large or fast-changing catalogues and on people who search twice and leave. Prefix filtering is free once the server says a result is complete, so return a total count or a complete flag with each response.

**Model limits:** fixed latencies, an exact-match cache and a scripted key sequence; it omits ranking, cache expiry and server rate limits. The cache comparison draws names from 8 letters, sorts results alphabetically and treats a result of 10 or fewer as complete.

## How it's done in production

- ARIA APG [Combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)
- HTTP cache plus an in-memory cache: Algolia's JavaScript client keeps responses in memory until the page reloads, by default in browsers ([Algolia: Caching](https://www.algolia.com/doc/libraries/sdk/caching))
- React Aria [`ComboBox`](https://react-aria.adobe.com/ComboBox) and Headless UI [`Combobox`](https://headlessui.com/react/combobox): React components that pair a text input with a popup list of options
- MDN [`combobox` role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/combobox_role): `aria-expanded` is the one required attribute; `aria-controls` and `aria-activedescendant` are usually needed too
- MDN [`compositionend`](https://developer.mozilla.org/en-US/docs/Web/API/Element/compositionend_event): fires when the input method finishes or cancels a composition, so search after it

## Interview angle

1. Design autocomplete for global search. *Hint:* Debounce, abort the in-flight request, cache by query and paint only the latest generation: 6 keystrokes made 1 request in the demo. *Follow-up:* What changes on a mobile keyboard?
2. What should the typeahead cache hold? *Hint:* Exact matches saved 11% of 6779 requests; filtering complete shorter results locally saved 23%. *Follow-up:* How does the client know a result is complete?
3. When would you download the whole index instead? *Hint:* It cut requests from 6779 to 200 but moved 8000 KB against 5365.9 for 10 searches each, so it pays off for small catalogues and frequent searchers. *Follow-up:* How would you keep the index fresh?
4. Where should suggestion caching live: the HTTP cache, an in-memory LRU, or both? *Hint:* The HTTP cache can reuse a fresh response across page loads; a small in-memory LRU makes backspace and retype instant (challenge 1 bounds it). *Follow-up:* How big should the LRU be, and what evicts first?
5. What are the accessibility essentials of the combobox pattern? *Hint:* An input with role combobox, a listbox popup, `aria-expanded`, `aria-controls` and `aria-activedescendant`, so focus stays in the input. *Follow-up:* How do you announce the result count?
6. How do you avoid XSS in highlights? *Hint:* Return highlight ranges as offsets and render text nodes with mark elements, never an HTML string built from user text (challenge 2). *Follow-up:* Why is escaping the query alone not enough?
7. What goes wrong with Chinese, Japanese and Korean input? *Hint:* An input method composes a character over several keystrokes, so searching before `compositionend` sends half-typed text. *Follow-up:* How would you test that without an input method installed?
8. Draw the pipeline that composes debounce, cache and abort. *Hint:* Keystroke, then debounce, then a cache lookup that also aborts the in-flight search, then a fetch with a signal, then a generation check before paint. *Follow-up:* Which step stops a stale response from painting?

## Red flags

- Fetch on every keypress
- No AbortSignal
- Painting out-of-order responses
- HTML concatenation for highlights

## Challenges

1. **`createTypeaheadLru`**: bound the cache with LRU eviction.
2. **`highlightRanges`**: safe ranges, not HTML strings.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-03/13-typeahead).

## Go further

- [Chapter 08](../../part-02/08-abort-races-and-stale/) abort races
- [Chapter 14](../14-selection-and-focus/) listbox keyboard model
