# 81 · CDN and Edge Architecture

> Level: L5 · Part 18 · Builds on: 06, 26

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/81-cdn-and-edge-architecture/). Bug cases on this topic: [Edge SSR and the Cold Start Users Feel](https://frontendcasebook.com/edge-ssr-cold-start/), [Static Site, Zero Backend (L0)](https://frontendcasebook.com/static-site-zero-backend/), [stale-while-revalidate for Shells](https://frontendcasebook.com/stale-while-revalidate/).
<!-- casebook:end -->

## The problem

A shop puts a CDN in front of its server-rendered pages, and the origin still serves two thirds of all requests. Newsletter links carry `utm_source`, Facebook and Instagram ads add a unique `fbclid`, and some links write `view=grid&lang=en` where others write `lang=en&view=grid`, so the same page is cached under thousands of keys. Signed-in pages send `Vary: Cookie`, which gives every user their own copy. And when one product's price changes, someone purges the whole CDN, and the origin takes 2.4 times its normal load for the next ten seconds.

## How it works

![Diagram: edge POPs, then origin shield, then origin](diagram.svg)

`traffic` generates 200,000 requests over 600 s to 20 edge locations (points of presence, POPs): 80% for 5,000 product pages and 20% for 50 category pages, both with Zipf popularity, and 30% with tracking parameters. `simulate` caches each response for 60 s at the edge and, if enabled, at an origin shield: one regional cache that every edge asks before the origin. An edge hit costs 20 ms, a shield hit 60 ms, and an origin fetch 170 to 180 ms.

Keying the cache by the full URL gives a 33.8% edge hit rate and 132,308 origin requests. `normalize` drops tracking parameters and sorts the rest: 60.4% and 79,223. The shield collapses the 20 edges' misses into one: 24,542 origin requests, a mean of 51 ms. Stale-while-revalidate serves an expired copy for up to 300 s while it refreshes in the background, so the origin does the same work (24,542) but only 18,336 requests wait for it, and the mean falls to 39 ms.

`cacheKey` shows the personalisation trap: `Vary: Cookie` turns every user into a separate cache entry and the hit rate falls to 0.3%, while an edge function that maps the cookie to a small variant (signed in or not, times 5 countries) keeps 55.9%. `taggedWith` gives each cached page a surrogate key per product it shows. When product 7's price changes, purging everything removes 31,377 objects and sends 1007 requests to the origin in the next 10 s, against 419 before; purging the surrogate key `product:7` removes 42 objects and sends 346.

## The code

- [`traffic`, `zipf`](cdn-and-edge-architecture.ts): requests with skewed popularity and tracking parameters
- [`normalize`, `cacheKey`](cdn-and-edge-architecture.ts): the cache key, raw, normalised, varied on the cookie, or an edge variant
- [`simulate`, `LAT`, `TTL`, `SWR`](cdn-and-edge-architecture.ts): edge, shield and origin with stale-while-revalidate and purges
- [`taggedWith`](cdn-and-edge-architecture.ts): surrogate keys for targeted purges

## Run it

```bash
npx tsx chapters/part-18/81-cdn-and-edge-architecture/demo.ts
npx vitest run 81-cdn-and-edge-architecture
```

<!-- demo-output:start -->
```text
MODEL: 200000 page requests over 600 s to 20 edge locations; 5000 product and 50 category pages; 30% of links carry tracking parameters; 60 s TTL
[1/3] Caching layers, added one at a time
setup                                               edge hit rate  origin requests  requests that waited for the origin  mean latency
--------------------------------------------------  -------------  ---------------  -----------------------------------  ------------
no CDN                                              0.0%           200000           200000                               180 ms
CDN, cache key = the full URL                       33.8%          132308           132308                               119 ms
+ key drops tracking parameters and sorts the rest  60.4%          79223            79223                                79 ms
+ origin shield                                     60.4%          24542            24542                                51 ms
+ stale-while-revalidate (300 s)                    78.9%          24542            18336                                39 ms
[2/3] Personalised HTML: vary the cache on the cookie, or compute a small variant at the edge
cache key                               edge hit rate  origin requests  mean latency
--------------------------------------  -------------  ---------------  ------------
Vary: Cookie                            0.3%           197148           178 ms
edge variant (signed in × 5 countries)  55.9%          62895            70 ms
[3/3] Product 7's price changes at 300 s: purge everything, or only what is tagged with product 7
purge                             objects removed  origin requests in the 10 s before  origin requests in the 10 s after
--------------------------------  ---------------  ----------------------------------  ---------------------------------
purge everything                  31377            419                                 1007
purge by surrogate key product:7  42               419                                 346

RESULT: edge hit rate 33.8% keyed by the full URL, 60.4% with a normalised key; origin requests fall from 200000 to 132308, 79223 and 24542 with a shield; stale-while-revalidate keeps them at 24542 but cuts requests that wait for the origin to 18336.
        Vary: Cookie hits 0.3% against 55.9% for an edge variant; purging everything removes 31377 objects and sends 1007 requests to origin in 10 s, a surrogate key removes 42 and sends 346.
```
<!-- demo-output:end -->

## Trade-offs

A normalised cache key trades correctness risk for hit rate: dropping a parameter the page actually uses serves the wrong content, so an allowlist of known parameters is safer than a denylist of tracking ones. An origin shield adds a hop to every miss and a single region that can fail, in exchange for far less origin load. Stale-while-revalidate means some users see content up to 360 s old (60 s fresh plus 300 s stale), which is fine for a product description and not for stock levels or prices at checkout. Edge personalisation keeps pages cacheable but moves logic into a runtime with limited CPU time, a database that is often far from the edge, and a separate deploy, and the set of variants must stay small or the hit rate collapses again. Surrogate-key purges need every response tagged correctly; a missed tag leaves stale content cached until it expires.

**Model limits:** latencies are fixed per hop, every POP gets the same share of traffic, the shield never fails or fills up, a background refresh completes instantly, origin capacity is unlimited, purges reach every POP at the same moment, and popularity does not change over time.

## How it's done in production

- [RFC 9111: HTTP caching](https://www.rfc-editor.org/rfc/rfc9111.html) and [MDN: `Cache-Control`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control): what shared caches may store and for how long
- [RFC 5861: `stale-while-revalidate`](https://www.rfc-editor.org/rfc/rfc5861.html) and [web.dev: keeping things fresh](https://web.dev/articles/stale-while-revalidate): serving stale content while refreshing
- [Cloudflare: cache keys](https://developers.cloudflare.com/cache/how-to/cache-keys/) and [MDN: `Vary`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Vary): what decides whether two requests share an entry
- [Fastly: shielding](https://www.fastly.com/documentation/guides/concepts/shielding/): an origin shield in front of the origin
- [Fastly: purging with surrogate keys](https://www.fastly.com/documentation/guides/full-site-delivery/purging/working-with-surrogate-keys/): targeted invalidation by tag
- [Cloudflare Workers](https://developers.cloudflare.com/workers/): code at the edge that can rewrite cache keys and assemble variants
- [RFC 9211: the `Cache-Status` header](https://www.rfc-editor.org/rfc/rfc9211.html): reporting hits, misses and stale responses per cache layer

## Interview angle

1. Why can a CDN have a low hit rate on pages that are identical? *Hint:* The cache key includes the full URL, so tracking parameters and parameter order split one page into many entries: 33.8% hit rate against 60.4% normalised. *Follow-up:* Why is an allowlist safer than stripping known tracking parameters?
2. What does an origin shield change? *Hint:* Every edge's miss goes to one regional cache first, so the origin sees one request per object per TTL: 79,223 origin requests fell to 24,542. *Follow-up:* What does the shield cost you?
3. What does stale-while-revalidate improve, and what does it not? *Hint:* Users stop waiting for refreshes, so origin waits fell from 24,542 to 18,336, but the origin still does the same refresh work. *Follow-up:* Which content should never be served stale?
4. Why is `Vary: Cookie` on HTML a problem, and what would you do instead? *Hint:* Every user gets their own cache entry, so the hit rate fell to 0.3%; an edge function that maps the cookie to a few variants kept 55.9%. *Follow-up:* What belongs in client-side personalisation instead?
5. How would you invalidate a product page and every listing that shows it? *Hint:* Tag responses with surrogate keys and purge by tag: 42 objects instead of 31,377, and no origin spike. *Follow-up:* What happens if a response misses a tag?
6. How would you protect the origin after a full purge or a cold deploy? *Hint:* Collapse concurrent requests for the same object into one fetch, serve stale while refreshing, and warm the most popular pages first. *Follow-up:* How do you warm a cache without stampeding the origin?
7. How would you decide what to cache for a server-rendered page with a signed-in header? *Hint:* Cache the shared shell at the edge and load the personal parts separately or fill them in at the edge. *Follow-up:* How does streaming SSR (chapter 26) interact with caching?
8. How would you debug a page that sometimes shows old content? *Hint:* Read each layer's `Cache-Status` entry and the `Age` header, check the cache key and Vary, and check which purges ran. *Follow-up:* What would you log at the edge to make this easy next time?

## Red flags

- `Vary: Cookie` or `Vary: User-Agent` on HTML at a shared cache
- Tracking parameters left in the cache key
- Purging the whole CDN to change one page
- `Cache-Control: private` or `no-store` on every page by default
- Edge functions with unbounded variants or calls back to the origin on every request

## Challenges

1. **`allowlistKey`**: build a cache key from an allowlist of query parameters: drop everything else, sort by name and value, keep repeated values, normalise host case, default ports, dot segments, percent-encoding and fragments.
2. **`createCollapsingCache`**: collapse concurrent misses: while a fetch for a key is in flight, later requests wait for it instead of starting another, and fresh entries are hits until the TTL ends.

```bash
npx vitest run --config vitest.challenges.config.ts 81-cdn-and-edge-architecture
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-18/81-cdn-and-edge-architecture).

## Go further

- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP cache headers): the headers every layer here reads
- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): the pages being cached
- [Chapter 72](../../part-17/72-cors-and-preflight/) (CORS and preflight): why `Vary: Origin` matters for shared caches
- [web.dev: time to first byte](https://web.dev/articles/ttfb): where the edge shows up in field metrics
