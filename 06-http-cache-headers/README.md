# 06 · HTTP Cache Headers

> Freshness (`max-age`) vs validation (`ETag`) — HIT, STALE, MISS, REVALIDATE.

## The problem

APIs return `Cache-Control: no-store` on hashed static assets, or omit validators so every navigation refetches. Without a clear policy model, “why didn’t it cache?” becomes folklore. Interviewers expect you to separate **freshness** from **revalidation**.

## How it works

![Diagram](../assets/06-http-cache-headers.svg)

`evaluate(request, stored, now)`:

| Outcome | Meaning |
|---|---|
| `HIT` | Fresh within `max-age` — no network |
| `REVALIDATE` | Stale (or `no-cache`) but has ETag/Last-Modified — conditional GET |
| `STALE` | Expired with no validator |
| `MISS` | No entry, wrong URL, unsafe method, or `no-store` |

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

## How it's done in production

- [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111) HTTP Caching
- Chrome DevTools Network: Size = “(disk cache)” / 304
- CDNs and browsers both cache — HTML vs hashed assets differ

## Interview angle

1. Explain max-age vs Expires vs ETag. *Follow-up:* What is a 304?
2. When do you choose no-store vs no-cache?
3. How does `Vary: Accept-Encoding` / Cookie break cache hit rate?
4. Design cache headers for hashed JS (`app.abc123.js`) vs `index.html`.
5. What is stale-while-revalidate UX-wise?
6. How do CDNs and browser caches differ for HTML?
7. How would a Service Worker change your header strategy? (high level)
8. How do you debug “why didn’t it cache?” in DevTools?

## Red flags

- `Cache-Control: no-store` on static hashed assets
- No validators and short max-age on hot APIs without measuring
- Ignoring `Vary` when personalizing responses

## Challenges

1. **`evaluateSWR`** — stale-while-revalidate serves stale + background refresh.
2. **`cacheKey`** — Vary-aware request keying.

```bash
npx vitest run --config vitest.challenges.config.ts 06-http-cache-headers
```

## Go further

- Service Worker caching strategies (roadmap offline pack)
- Chapter 09 normalized client cache (different layer than HTTP)
