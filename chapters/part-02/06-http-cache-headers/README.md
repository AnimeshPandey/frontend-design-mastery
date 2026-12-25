# 06 · HTTP Cache Headers

> Level: L3 · Part 2 · Builds on: none

> Freshness (`max-age`) against validation (`ETag`): HIT, STALE, MISS and REVALIDATE.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/06-http-cache-headers/). Bug cases on this topic: [Cache-Control on Static Assets](https://frontendcasebook.com/cache-control-static/), [ETags and 304 Not Modified](https://frontendcasebook.com/etag-conditional/), [stale-while-revalidate for Shells](https://frontendcasebook.com/stale-while-revalidate/).
<!-- casebook:end -->

## The problem

APIs return `Cache-Control: no-store` on hashed static assets, or omit validators so an expired copy is downloaded again in full instead of confirmed with a 304. Without a clear policy model, "why didn't it cache?" becomes folklore. Interviewers expect you to separate **freshness** from **revalidation**.

## How it works

![Diagram: request, then cache, then HIT/REVAL](diagram.svg)

`evaluate(request, stored, now)`:

| Outcome | Meaning |
|---|---|
| `HIT` | Fresh within `max-age`; no network request |
| `REVALIDATE` | `no-cache`, or stale with an ETag/Last-Modified: ask the server first (a conditional GET when there is a validator) |
| `STALE` | Expired with no validator |
| `MISS` | No entry, wrong URL, a method other than GET or HEAD, or `no-store` |

Production policies use directives the model leaves out. `immutable` tells browsers that support it not to revalidate a fresh response even on reload, which suits hashed asset URLs. `stale-while-revalidate` lets a cache answer with a stale response while it fetches a fresh one in the background ([chapter 81](../../part-18/81-cdn-and-edge-architecture/) covers it at the CDN). `private` keeps a response out of shared caches such as CDNs, so anything personal needs `private` or `no-store`, and `s-maxage` gives shared caches a lifetime of their own. The usual split is a year of `immutable` caching for hashed files and `no-cache` (always revalidate) for HTML, so a deploy shows up on the next navigation.

The third comparison tests that split against a simulated day. `views` gives 1,000 people sessions of page views a couple of minutes apart, every few hours, across 10 routes; `deployDay` deploys at 06:00, 12:00 and 18:00, each changing the app shell and one route bundle. With `max-age=1 hour` on everything and no hashes in file names, 1176 of 41313 views showed an old release and 786 mixed two releases, such as new HTML with an old app shell, which is how a deploy breaks pages for people who were already on the site. `no-cache` everywhere was always current but cost 5 requests per view, most of them 304s. Hashed, immutable assets with `no-cache` HTML cost 1.37 requests per view with no stale or mixed views. Giving the HTML `max-age=10 minutes` saved a little more (1.16) and showed an old release in 60 views, never a mixed one, because the HTML always names the hashed bundles it was built with.

## The code

- [`CachePolicy`](http-cache-headers.ts) / [`evaluate`](http-cache-headers.ts)

## Run it

```bash
npx tsx chapters/part-02/06-http-cache-headers/demo.ts
npx vitest run 06-http-cache-headers
```

<!-- demo-output:start -->
```text
SIMULATION: max-age=60 response with ETag, requests at t=30s and t=90s
[1/3] Cache decisions
when                   outcome     age ms  network?
---------------------  ----------  ------  --------
t=30s same URL         HIT         30000   0
t=90s same URL + ETag  REVALIDATE  90000   1
wrong URL              MISS        0       1
no-store stored        MISS        0       1
[2/3] What changed
  Inside max-age the cache served a HIT with zero network.
  Past max-age the ETag forced REVALIDATE (conditional GET / 304 path).
[3/3] A day with deploys at 06:00, 12:00 and 18:00: 1,000 people, 10 routes, an app shell and route bundles
headers                                                  requests per view  MB transferred  views of an old release  views mixing two releases
-------------------------------------------------------  -----------------  --------------  -----------------------  -------------------------
max-age=1 hour on everything, file names without hashes  1.89               1407.5          1176                     786
no-cache on everything                                   5                  1454.1          0                        0
hashed assets immutable for a year, HTML no-cache        1.37               1409.1          0                        0
hashed assets immutable, HTML max-age=10 minutes         1.16               1405.8          60                       0

RESULT: t=30s → HIT (network 0); t=90s → REVALIDATE (validate with ETag).
        max-age=60: fresh HIT, then REVALIDATE when stale validators exist.
        over 41313 views: max-age=1 hour on unhashed files gave 1176 views of an old release and 786 mixing two; no-cache everywhere 5 requests per view; hashed immutable assets with no-cache HTML 1.37 and 1409.1 MB with none stale; HTML max-age=10 minutes 60 old views.
```
<!-- demo-output:end -->

**Experiment:** Remove the ETag from `stored` and re-run. What does t=90s become?

## Trade-offs

| Header intent | Good for | Bad for |
|---|---|---|
| `max-age` long + hashed URL | JS/CSS fingerprints | HTML shell that must update |
| `no-cache` + ETag | Always validate, reuse body on 304 | Extra RTT every time |
| `no-store` | Sensitive personalized data | Immutable CDN assets |

Revalidation mostly costs round trips: `no-cache` everywhere moved only 3% more data than the hashed setup (1454.1 against 1409.1 MB) but needed 5 requests per view instead of 1.37. Long caching on unhashed files does its worst damage through skew, HTML and code from different releases on one page, more than through staleness.

**Model limits:** max-age, no-cache, no-store and validators for one stored response; it omits s-maxage, Vary, stale-while-revalidate, heuristic freshness, the Age header and shared caches; the deploy day models one private cache per person, sessions and routes drawn at random, and no CDN, service worker or deleted old assets.

## How it's done in production

- [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html) HTTP Caching
- Chrome DevTools Network: Size = "(disk cache)" or "(memory cache)", or Status 304
- CDNs and browsers both cache, and HTML needs different rules from hashed assets
- MDN [HTTP caching guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching): freshness, validation and heuristics
- MDN [`Cache-Control`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control): every directive this chapter evaluates
- web.dev [Prevent unnecessary network requests with the HTTP Cache](https://web.dev/articles/http-cache): header recipes for assets and HTML
- web.dev [Keeping things fresh with stale-while-revalidate](https://web.dev/articles/stale-while-revalidate): the UX behind the first challenge

## Interview angle

1. How do `max-age`, `Expires` and `ETag` differ? *Hint:* max-age is a relative lifetime that overrides the absolute Expires date; ETag is the validator once freshness ends: at 30 s the demo served a HIT, at 90 s a REVALIDATE. *Follow-up:* What does a 304 save, and what does it not?
2. When do you choose `no-store` and when `no-cache`? *Hint:* no-store keeps no copy, for sensitive data; no-cache stores but revalidates before every use. *Follow-up:* Which fits an account page with personal data?
3. Design cache headers for hashed JS and for `index.html`. *Hint:* Hashed files immutable for a year, HTML no-cache: 1.37 requests per view and no stale or mixed views across three deploys. *Follow-up:* What happens to people mid-session during a deploy?
4. What goes wrong with `max-age=1 hour` on files without hashes? *Hint:* 1176 views showed an old release and 786 mixed HTML and code from two releases, mostly new HTML with old code. *Follow-up:* Which errors would that show in production logs?
5. What does `no-cache` on everything cost? *Hint:* Always current, but 5 requests per view, most of them 304s, so the cost is round trips. *Follow-up:* When is that cost acceptable?
6. Is a short `max-age` on HTML safe with hashed assets? *Hint:* 10 minutes cut requests to 1.16 per view and showed an old release in 60 views, but never mixed releases. *Follow-up:* What has to stay on the server for those 60 views to work?
7. How does `Vary` affect hit rate? *Hint:* Each distinct value of a varied header is its own cache entry, so `Vary: Cookie` splits a shared cache per user. *Follow-up:* How would you keep personalisation from varying the whole page?
8. How do you debug "why didn't it cache?" in DevTools? *Hint:* Read Cache-Control, Vary and validators on the response and check whether the size column says disk cache or memory cache, or the status is 304. *Follow-up:* What does the disable-cache checkbox change?

## Red flags

- `Cache-Control: no-store` on static hashed assets
- No validators and short max-age on hot APIs without measuring
- Ignoring `Vary` when personalizing responses
- Giving index.html a long max-age so users keep pointing at old asset hashes

## Challenges

1. **`evaluateSWR`**: stale-while-revalidate serves stale + background refresh.
2. **`cacheKey`**: Vary-aware request keying.

```bash
npx vitest run --config vitest.challenges.config.ts 06-http-cache-headers
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-02/06-http-cache-headers).

## Go further

- [Chapter 32](../../part-08/32-service-worker-cache/) service worker caching strategies, and [chapter 33](../../part-08/33-offline-sync-conflicts/) for writes made offline
- [Chapter 09](../09-normalized-cache/) normalized client cache (different layer than HTTP)
