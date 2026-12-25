# 48 · URL State and Deep Linking

> Level: L3 · Part 13 · Builds on: 13, 25

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/48-url-state-and-deep-linking/). Bug cases on this topic: [When Filters Paralyze Dashboards](https://frontendcasebook.com/choice-paralysis-filters/), [URL as Source of Truth for Filters](https://frontendcasebook.com/url-as-source-of-truth/).
<!-- casebook:end -->

## The problem

A product search has eight facets: a text query, a category, brands, a minimum and a maximum price, a minimum rating, an in-stock toggle and a sort order. If those live only in component memory, the address bar never changes: a user who copies the link to share a filtered view sends the plain search page. In the demo, 100 seeded filter states shared as links reproduce 0 of 100 when the state lives in memory and 100 of 100 when it lives in the URL. Moving state into the URL brings its own trap: calling `pushState` on every keystroke turns a 40-character query into 40 history entries, and the user must press Back 40 times just to get back to the empty search page. Replacing the entry while typing leaves 1.

## How it works

![Diagram: in-memory filters, then URL state, then history policy](diagram.svg)

`Filters` is the state and `DEFAULTS` its starting value. `toSearch(filters)` writes only the values that differ from the defaults, with brands sorted, so the default view has a clean URL and equal filters produce the same string. `fromSearch(search)` is the reverse, and it treats the URL as user input: unknown categories and sort orders fall back to defaults, unknown brands are dropped, numbers are rounded and clamped, `max` cannot go below `min`, and the query is cut to 100 characters. The demo feeds it a hand-edited link with a negative price, a huge maximum, a non-numeric rating, a script tag as the sort and a duplicated brand, and gets back just `brand=acme`.

`shareLinks(rng, n, store)` generates seeded filter states with `randomFilters`, builds the link each store would show, opens it with `fromSearch` and counts how many reproduce the original. `createHistory` models the session history stack with `push`, `replace` and `back`, where pushing after Back drops the forward entries. `typeQuery(text, policy)` types a query and records each keystroke either with a push or, after one push when typing starts, with a replace, then counts the entries added and the Back presses needed to get back to the empty search page.

## The code

- [`toSearch`, `fromSearch`, `DEFAULTS`](url-state-and-deep-linking.ts)
- [`randomFilters`, `shareLinks`](url-state-and-deep-linking.ts)
- [`createHistory`, `typeQuery`](url-state-and-deep-linking.ts)

## Run it

```bash
npx tsx chapters/part-13/48-url-state-and-deep-linking/demo.ts
npx vitest run 48-url-state-and-deep-linking
```

<!-- demo-output:start -->
```text
MODEL: a product search with 8 facets (q, category, brands, min, max, rating, in stock, sort)
[1/3] 100 seeded filter states shared as links
state lives in     links reproduced
-----------------  ----------------
component memory   0 of 100
URL search params  100 of 100
[2/3] Typing a 40-character query
history policy             history entries  Back presses to leave
-------------------------  ---------------  ---------------------
pushState per keystroke    40               40
replaceState while typing  1                1
[3/3] A hand-edited link is parsed, not trusted
  min=-50&max=9e9&rating=banana&sort=<script>&brand=acme&brand=acme → brand=acme

RESULT: shared links: memory reproduces 0 of 100, URL state 100 of 100.
        history entries for a 40-keystroke query: 40 with push per keystroke, 1 with replace.
```
<!-- demo-output:end -->

## Trade-offs

The URL is the only state that survives a reload, a new tab, a bookmark and a shared link, and the router already owns it (chapter 25). The cost is a serialization format you now support forever, because old links keep arriving; a parser that must accept anything; a length limit (Apache and nginx reject request lines over about 8 KB by default); and URLs that end up in logs, analytics and referrer headers, so nothing private belongs there. Not everything should go in: scroll position, an open dropdown or a hover state are tied to one visit and belong in history entry state, which Back and Forward restore without making the link longer. Push or replace is a product decision: push when the user would expect Back to undo the change (a new search, a page of results), replace for refinements in progress (typing, dragging a slider).

**Model limits:** filters change atomically and links are opened by the same version of the app, so there is no migration of old link formats, no server rendering, no length limit and no encoding edge cases beyond what `URLSearchParams` handles. The counts show the principle: state that is not in the URL cannot be shared, and history entries follow how often you push, not how much the user changed.

## How it's done in production

- MDN [`History.pushState()`](https://developer.mozilla.org/en-US/docs/Web/API/History/pushState) and [`History.replaceState()`](https://developer.mozilla.org/en-US/docs/Web/API/History/replaceState): adding and replacing session history entries, with per-entry state
- MDN [`URLSearchParams`](https://developer.mozilla.org/en-US/docs/Web/API/URLSearchParams) and the WHATWG [URL standard](https://url.spec.whatwg.org/#interface-urlsearchparams): parsing and serialising query strings
- TanStack Router, [Search params](https://tanstack.com/router/latest/docs/guide/search-params): validated, typed search params as first-class route state
- React Router, [`useSearchParams`](https://reactrouter.com/api/hooks/useSearchParams): reading and writing search params, with a `replace` option
- MDN [`History.scrollRestoration`](https://developer.mozilla.org/en-US/docs/Web/API/History/scrollRestoration) and [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API): restoring transient state on Back and Forward

## Interview angle

1. Users share links to a filtered product list and the recipient sees the unfiltered list. What is wrong? *Hint:* The filters live in component memory, so the URL never changes; serialise them into search params and parse them on load, which takes the demo from 0 to 100 of 100 links reproduced. *Follow-up:* Which facets would you leave out of the URL?
2. Should typing in a search box push a history entry per keystroke? *Hint:* No: that makes 40 entries for a 40-character query and Back stops working as a way out; replace while typing and push once when the search starts or commits. *Follow-up:* How should a price slider behave?
3. Why must URL parsing be defensive? *Hint:* A URL is user input from links, bookmarks and hand edits, so unknown values fall back to defaults, numbers are clamped and nothing is trusted or rendered as HTML. *Follow-up:* What happens to links after you rename a facet value?
4. Why omit default values and sort repeated params? *Hint:* So the default view has a clean URL and equal filters produce one canonical string, which keeps cache keys, analytics and shared links consistent. *Follow-up:* Where would a non-canonical URL cause duplicate cache entries (chapter 46)?
5. What belongs in history entry state rather than the URL? *Hint:* Things tied to one visit that Back and Forward should restore but a shared link should not carry: scroll position, an expanded panel, a half-open drawer. *Follow-up:* How do you restore scroll when the list loads asynchronously?
6. How does URL state relate to the rest of your state taxonomy? *Hint:* The router owns it; components read from the URL instead of keeping a copy, so there is one owner and no desync between the address bar and the screen (chapter 42). *Follow-up:* How do you keep a typeahead input responsive if it reads from the URL (chapter 13)?
7. What should never go in a URL? *Hint:* Secrets, tokens and personal data, because URLs are logged, stored in history and sent in referrer headers. *Follow-up:* How do you link to a view that depends on private data?
8. How do you evolve a URL format without breaking old links? *Hint:* Keep parsing old names as aliases, redirect or replace to the canonical form on load, and version the format only when unavoidable. *Follow-up:* How would you test that every old link still opens?

## Red flags

- Filters, tabs or pagination kept only in memory, so links and reloads lose them
- `pushState` on every keystroke or slider tick
- Parsing the URL with `JSON.parse` or trusting its values without validation
- Several components each keeping their own copy of URL state
- Tokens or personal data in query strings
- Scroll and panel state lost on Back because it was neither in the URL nor in history state

## Challenges

1. **`canonicalize`**: given a query string and a defaults record, drop empty values and values equal to their default, remove duplicate key-value pairs, and sort by key then value, so equal filters always serialise the same way.
2. **`createRestoringRouter`**: a router with `navigate`, `back`, `forward` and `setTransient`, where each history entry keeps its own transient state outside the URL and Back and Forward return `{ url, transient }`.

```bash
npx vitest run --config vitest.challenges.config.ts 48-url-state-and-deep-linking
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-13/48-url-state-and-deep-linking).

## Go further

- [Chapter 13](../../part-03/13-typeahead/) (typeahead): the input whose keystrokes this chapter keeps out of history
- [Chapter 25](../../part-06/25-client-routing/) (client routing): the router that owns URL state
- [Chapter 42](../42-state-taxonomy-and-ownership/) (state taxonomy and ownership): URL state as its own kind of state
- Chrome for Developers, [Navigation API](https://developer.chrome.com/docs/web-platform/navigation-api): a newer API for intercepting navigations and keeping per-entry state
