# Interview 12 · Design a faceted product listing page

> 45-minute frontend system design mock. Level: L4. Chapters: 12, 13, 18, 42, 46, 48.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Catalogue size, facet count, SEO, shareable links, device class |
| Estimate | 5 | Results per page, facet counts payload, requests per filter change, image bytes |
| API and client model | 5 | Search endpoint, facet counts, cache keys from canonical filters |
| Component tree | 10 | Filter panel, result grid, pagination or infinite scroll, URL as the state owner |
| Deep dives | 15 | URL state, query cache, typeahead, images, pagination |
| Wrap | 5 | Back and Forward behaviour, accessibility of filters, metrics |

## Clarifying questions

1. How big is the catalogue? → About 2 million products; a query rarely matches more than 50,000.
2. Which facets? → Category, brand (multi-select), price range, rating, in stock, and a sort order; eight in total with the text query.
3. Do facet options show counts? → Yes, and counts update with every other filter.
4. Must results rank in search engines? → Category pages do, with their main filters in the URL; arbitrary combinations do not.
5. Do people share filtered views? → Yes, links are pasted into chats and bookmarked, so they must reopen the same view.
6. Pagination or infinite scroll? → Numbered pages for category pages, infinite scroll on mobile search.
7. Which devices? → Mid-tier phones on 4G are the budget; most filtering happens on mobile.
8. How fresh is stock? → Within a few minutes; price must be correct at checkout, not on the listing.
9. Is there a search box with suggestions? → Yes, it suggests queries and categories as you type.

## Client-cost estimate

- **Requests:** without care, each filter tap and each keystroke is a search request; with debounced text input and one request per committed filter change, a session makes about 10 searches.
- **Payload:** 48 results at about 400 bytes each plus facet counts is about 25 KB of JSON per page before compression.
- **Images:** 48 thumbnails at 15 KB is about 720 KB per page, so only the first row loads eagerly and every image has reserved dimensions.
- **DOM:** a page of 48 cards at about 30 nodes each is under 1,500 nodes; infinite scroll past 10 pages needs virtualization.
- **History:** a price slider dragged through 30 positions must not create 30 Back steps.

## API and client model

- `GET /search?q=&category=&brand=&min=&max=&rating=&stock=&sort=&cursor=` returns results, the next cursor and the total.
- `GET /search/facets?<same filters>` returns counts per facet option, cacheable separately because it changes less often than the results.
- `GET /suggest?q=` returns query and category suggestions for the search box.
- Client state: the URL owns every filter; the query cache stores results and facet counts keyed by the canonical search string; the only local state is UI such as which facet groups are expanded.

## Component tree

```text
SearchPage (reads filters from the URL)
  SearchBox (typeahead, replaces history while typing)
  FacetPanel
    FacetGroup × 6 (checkbox groups, range inputs, counts)
  ActiveFilters (removable chips, "clear all")
  ResultGrid (48 cards, reserved image boxes)
  Pagination | InfiniteSentinel
```

## Deep dives

- [48 URL state and deep linking](../chapters/part-13/48-url-state-and-deep-linking/): filters kept in memory reproduce 0 of 100 shared links and URL state reproduces 100 of 100; pushing on every keystroke makes 40 history entries for a 40-character query against 1 with replace, so text and sliders replace while committed facet changes push.
- [46 query cache and invalidation](../chapters/part-13/46-query-cache-and-invalidation/): 8 simultaneous mounts of one query cost 1 request with in-flight dedup, so the result grid and the result count share one request keyed by the canonical filter string, and Back to a previous filter set is served from cache.
- [13 typeahead](../chapters/part-03/13-typeahead/): 6 keystrokes cost 1 request with a debounce and Backspace hits the cache, so the search box debounces, aborts and never paints a stale suggestion list.
- [18 images and CLS](../chapters/part-04/18-images-and-cls/): an unsized image scores a CLS of 1.0000 and a reserved box 0.0000, so every card reserves its thumbnail box and filtering never shifts the grid.
- [12 infinite scroll](../chapters/part-03/12-infinite-scroll/): a rapid sentinel fires 3 fetches for pages p0 to p2 with no duplicate page keys, so mobile scroll uses one in-flight load per cursor and stops at the terminal cursor.
- [42 state taxonomy and ownership](../chapters/part-13/42-state-taxonomy-and-ownership/): copies of state made 4 desyncs over 40 actions while one owner made 0, so the facet panel, chips and results all read the URL instead of keeping their own copies.

## Accessibility and security

Make each facet group a fieldset with a legend, use real checkboxes and range inputs, and announce the new result count politely after a filter change instead of moving focus. Keep focus on the control the user changed. Treat every URL parameter as untrusted input: parse, validate and clamp it, and never render a parameter as HTML. Do not put personal data in filter URLs, because they are logged and shared.

## Wrap

The URL is the owner of filter state, so links, reloads, Back and Forward all work. Canonical serialization keeps cache keys and analytics consistent. Watch time to results after a filter change, zero-result rate, CLS on the grid and the share of searches served from cache.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Keeps every filter in the URL with defensive parsing, and uses replace for typing and sliders, push for committed facet changes.
- **Senior:** Keys the query cache by a canonical filter string, dedups in-flight requests and serves Back from cache.
- **Senior:** Reserves image space, debounces and aborts the search box, and announces result counts without stealing focus.
- **Staff:** Defines the URL format as a versioned contract shared with SEO, analytics and marketing links, with aliases for renamed values.
- **Staff:** Agrees with the search team on facet-count cost and caching, since counts for every option are the expensive part.
- **Staff:** Instruments zero-result rate, filter usage and time to results, and uses them to decide which facets earn their space.
- **Principal:** Decides which filter combinations are indexable pages and which are not, weighing search traffic against crawl cost and duplicate content.
- **Principal:** Weighs a hosted search service against an in-house index by relevance control, cost per query and team ownership.
- **Principal:** Sets the policy for how many facets a page may show, because every facet adds backend cost and user choice overload.

## Red flags

- Filters kept only in component state, so links and reloads lose them
- A history entry per keystroke or slider tick
- Facet panel, chips and results each holding their own copy of the filters
- Cache keys built from unsorted parameters, so equal filters miss the cache
- Moving focus to the results after every checkbox change
- Rendering a URL parameter into the page as HTML

## Follow-ups

1. How do you keep facet counts fast when every option needs a count?
2. What happens to old shared links after you rename a brand or category value?
3. How do you make filtering work before JavaScript loads on a category page?
4. How would you show results instantly when the user goes Back to a previous filter set?
5. When would you switch from numbered pages to infinite scroll, and what breaks?
6. How do you test that every URL a user could type parses to a valid state?
