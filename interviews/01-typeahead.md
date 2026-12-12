# Interview 01 · Design autocomplete (typeahead)

> 45-minute frontend system design mock. Chapters: 01, 07, 08, 09, 13, 14, 21, 22. Paired design: [designs/01-typeahead](../designs/01-typeahead/).

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Device class, keyboard support, catalog size, analytics, user-generated text |
| Estimate | 5 | Requests per query, cache size, server QPS |
| API and client model | 5 | Suggest endpoint, result entity, cache key |
| Component tree | 10 | Input, listbox, status region, data flow |
| Deep dives | 15 | Debounce, latest-wins, composition, safe highlight, combobox a11y |
| Wrap | 5 | Abuse, empty states, IME, rollout |

## Clarifying questions

1. Where does search run? → Global search across users, projects and docs, on desktop and mobile web.
2. How fast must suggestions feel? → Visible about 300 ms after the last keystroke: a 200 ms debounce plus roughly 80 ms of network.
3. How large is the catalog? → 10 million records server-side; the client never holds it.
4. Is keyboard use required? → Yes: arrows, Enter and Escape must all work.
5. What does analytics need? → One impression per settled result set and one event when a result is selected.
6. Can titles contain user-generated text? → Yes, so highlighting must never produce markup from titles.
7. Which devices matter? → Include low-end Android on a slow connection.
8. Is search available logged out? → No, logged-in only, so a session cookie accompanies every request.
9. How do IMEs behave? → Composition input (Chinese, Japanese, Korean) must not fire a query per candidate.

## Client-cost estimate

- **Traffic:** 50,000 concurrent users, about 0.3 queries per second each, so roughly 15,000 queries per second reach the suggest service. A 200 ms debounce turns about 6 keystrokes into about 1 request per query burst.
- **DOM:** a combobox with 8 suggestions is about 20 nodes, far below the 1,000 to 2,000 interactive-node warning line.
- **Memory:** an LRU of 200 queries at about 2 KB each is roughly 400 KB, which is bounded by policy.
- **Main thread:** rendering 8 rows is far below the 50 ms long-task line; the risk is network and ordering, not CPU.

## API and client model

- `GET /suggest?q=&limit=8` returns `{ items: [{ id, title, type, score }] }`, cacheable at the CDN for popular prefixes.
- `POST /suggest/select` with `{ id, q, rank }` records which suggestion was chosen.
- Client state: a map of `query -> ids` (the LRU), entities by id for titles, and a generation counter so only the newest query may paint.

## Component tree

```text
SearchBox
  input[role=combobox aria-expanded aria-controls aria-activedescendant]
  Listbox (role=listbox, options with stable ids)
  StatusRegion (polite live region: "8 results")
Cache (LRU) -> LatestOnlyFetcher -> HTTP
```

Data flow: keystroke, debounce, cache lookup, abort-aware fetch, generation check, paint.

## Deep dives

- [01 debounce and throttle](../chapters/part-01/01-debounce-throttle/): the same 200 key events produce 200 raw calls, 1 call with a 300 ms debounce and 21 with a 100 ms throttle, so debounce is the right gate for a search box.
- [08 abort, races and stale results](../chapters/part-02/08-abort-races-and-stale/): after the race the view shows the latest query, 1 request was aborted and 0 remain in flight, which is why a slow early response cannot overwrite a newer one.
- [13 typeahead](../chapters/part-03/13-typeahead/): 6 keystrokes cost 1 request and 1 cache hit, so backspacing and retyping a prefix never hits the network.
- [07 request waterfalls](../chapters/part-02/07-request-waterfalls/): if suggest needed auth and config first, three 200 ms steps would cost 600 ms sequentially against 200 ms in parallel, so fetch the config in parallel with the first query.
- [14 selection and focus](../chapters/part-03/14-selection-and-focus/): a single tabIndex of 0 and aria-activedescendant of option-0 keep focus in the input while arrows move the active option.
- [22 XSS and safe HTML](../chapters/part-05/22-xss-safe-html/): the innerHTML path ran 1 sink execution against 0 for textContent, so highlights are returned as ranges and rendered as text nodes.

The design demo shows the failure and the fix side by side: with abort off, 4 stale paints reach the screen; with latest-wins, 0 do.

## Accessibility and security

Use the ARIA 1.2 combobox pattern: the input keeps DOM focus, options carry ids, and `aria-activedescendant` names the active one. Announce the result count through a polite live region ([21](../chapters/part-04/21-accessible-patterns/)). Never build highlights by concatenating HTML: titles are user-generated, so return match ranges and render marks from text nodes. The session cookie should be HttpOnly and SameSite so a script cannot read it.

## Wrap

Measure INP on the input, request count per query, cache hit rate and the share of stale paints dropped. Rate-limit the endpoint per user to blunt scraping, show a distinct empty state and error state, treat IME composition end as the trigger, and ship a new ranker behind a feature flag with the old one as fallback.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Debounces input, aborts the previous request and ignores stale responses, and keeps an ARIA combobox with active-descendant focus.
- **Senior:** Sizes the cost: keystrokes per second times debounce gives requests per minute, and a prefix cache makes Backspace free.
- **Senior:** Handles empty, slow and error states without the list jumping or the input losing focus.
- **Staff:** Turns the widget into a shared component with a stable props contract, so search, mentions and address lookup reuse it.
- **Staff:** Defines the suggestion API's latency budget and cache headers with the backend team, and the metric that shows it is met.
- **Staff:** Plans rollout behind a flag with click-through rate and zero-result rate as the guard metrics.
- **Principal:** Decides whether suggestions belong in each product or in one search platform, and what that costs each team.
- **Principal:** Weighs client ranking against server ranking by cost, privacy and how fast each can change.
- **Principal:** Records which latency and relevance numbers would trigger a redesign, so the decision can be revisited with data.

## Red flags

- Fetching on every keypress with no debounce
- Ignoring AbortError, or painting responses that arrive out of order
- Building highlights with innerHTML from user-generated titles
- No keyboard support, or tabIndex on every suggestion
- An unbounded in-memory cache

## Follow-ups

1. What changes on a mobile keyboard with autocorrect and composition input?
2. How do you decide between a 150 ms and a 300 ms debounce?
3. Where do you cache: HTTP, memory LRU, or both, and why?
4. How would you rank on the client for recents without trusting stale server order?
5. What do you show offline or on slow 2G?
6. How would you test the race with a fake clock and a fake network?
