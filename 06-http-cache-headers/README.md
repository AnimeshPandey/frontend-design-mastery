# 06 · HTTP Cache Headers

> Level: L3 · Part 2 · Builds on: none

> Freshness (`max-age`) against validation (`ETag`): HIT, STALE, MISS and REVALIDATE.

## The problem

APIs return `Cache-Control: no-store` on hashed static assets, or omit validators so every navigation refetches. Without a clear policy model, "why didn't it cache?" becomes folklore. Interviewers expect you to separate **freshness** from **revalidation**.

## How it works

![Diagram](../assets/06-http-cache-headers.svg)

`evaluate(request, stored, now)`:

| Outcome | Meaning |
|---|---|
| `HIT` | Fresh within `max-age`; no network request |
| `REVALIDATE` | Stale (or `no-cache`) but has ETag/Last-Modified, so a conditional GET |
| `STALE` | Expired with no validator |
| `MISS` | No entry, wrong URL, unsafe method, or `no-store` |

Production policies use directives the model leaves out. `immutable` tells browsers that support it not to revalidate a fresh response even on reload, which suits hashed asset URLs. `stale-while-revalidate` lets a cache answer with a stale response while it fetches a fresh one in the background ([chapter 81](../81-cdn-and-edge-architecture/) covers it at the CDN). `private` keeps a response out of shared caches such as CDNs, so anything personal needs `private` or `no-store`, and `s-maxage` gives shared caches a lifetime of their own. The usual split is a year of `immutable` caching for hashed files and `no-cache` (always revalidate) for HTML, so a deploy shows up on the next navigation.

## The code

- [`CachePolicy`](http-cache-headers.ts) / [`evaluate`](http-cache-headers.ts)

## Run it

```bash
npx tsx 06-http-cache-headers/demo.ts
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
[3/3] What the numbers mean
  Freshness (max-age) and validation (ETag) are different levers.

RESULT: t=30s → HIT (network 0); t=90s → REVALIDATE (validate with ETag).
        max-age=60: fresh HIT, then REVALIDATE when stale validators exist.
```
<!-- demo-output:end -->

**Experiment:** Remove the ETag from `stored` and re-run. What does t=90s become?

## Trade-offs

| Header intent | Good for | Bad for |
|---|---|---|
| `max-age` long + hashed URL | JS/CSS fingerprints | HTML shell that must update |
| `no-cache` + ETag | Always validate, reuse body on 304 | Extra RTT every time |
| `no-store` | Sensitive personalized data | Immutable CDN assets |

**Model limits:** max-age, no-cache, no-store and validators for one stored response; it omits s-maxage, Vary, stale-while-revalidate, heuristic freshness, the Age header and shared caches.

## How it's done in production

- [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111) HTTP Caching
- Chrome DevTools Network: Size = "(disk cache)" / 304
- CDNs and browsers both cache, and HTML needs different rules from hashed assets
- MDN [HTTP caching guide](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching): freshness, validation and heuristics
- MDN [`Cache-Control`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control): every directive this chapter evaluates
- web.dev [Prevent unnecessary network requests with the HTTP Cache](https://web.dev/articles/http-cache): header recipes for assets and HTML
- web.dev [Keeping things fresh with stale-while-revalidate](https://web.dev/articles/stale-while-revalidate): the UX behind the first challenge

## Interview angle

1. Explain max-age vs Expires vs ETag. *Hint:* max-age is a relative freshness lifetime that supersedes the absolute Expires date, and ETag is the validator used once freshness ends. *Follow-up:* What is a 304?
2. When do you choose no-store vs no-cache? *Hint:* no-store forbids keeping any copy, for sensitive data, while no-cache allows storing but forces revalidation before each reuse. *Follow-up:* Which one fits an account page with personal data?
3. How does `Vary: Accept-Encoding` / Cookie break cache hit rate? *Hint:* Each distinct value of a varied header creates its own cache entry, so Vary: Cookie fragments a shared cache per user. *Follow-up:* How would you keep personalisation from varying the whole page?
4. Design cache headers for hashed JS (`app.abc123.js`) vs `index.html`. *Hint:* Hashed JS gets a long max-age with immutable because its URL changes per release, while index.html uses no-cache so it always revalidates. *Follow-up:* What goes wrong if index.html is cached for a day?
5. What does stale-while-revalidate mean for the user experience? *Hint:* The user gets the cached copy instantly while a background request refreshes it for the next view. *Follow-up:* What does the user see if the background refresh fails?
6. How do CDNs and browser caches differ for HTML? *Hint:* A CDN is shared across users and honours s-maxage and purges, while a browser cache is private and follows max-age. *Follow-up:* How do you purge HTML at the edge after a release?
7. How would a Service Worker change your header strategy? (high level) *Hint:* A service worker can answer from its own cache whatever the headers say, so headers then govern the worker's own fetches and updates. *Follow-up:* Why must the service worker script itself avoid long caching?
8. How do you debug "why didn't it cache?" in DevTools? *Hint:* Read the response headers for Cache-Control, Vary and validators and check the Network size column for disk cache or 304. *Follow-up:* What does the DevTools disable-cache checkbox change?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/06-http-cache-headers).

## Go further

- [Chapter 32](../32-service-worker-cache/) service worker caching strategies, and [chapter 33](../33-offline-sync-conflicts/) for writes made offline
- [Chapter 09](../09-normalized-cache/) normalized client cache (different layer than HTTP)
