# 32 · Service Worker Cache

> Level: L4 · Part 8 · Builds on: 06

> Cache-first hit ratio; skipWaiting lifecycle.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/32-service-worker-cache/). Bug cases on this topic: [Service Worker Stale Shell](https://frontendcasebook.com/service-worker-stale/).
<!-- casebook:end -->

## The problem

A site that must open offline or on a flaky network cannot rely on the HTTP cache alone. A service worker sits between the page and the network, so it can answer from its own cache, but it has a lifecycle of its own: a new version installs, waits until old clients close, then activates. Get the strategy or the update flow wrong and users are stranded on stale code, or served stale API data.

## How it works

![Diagram: SW, then cache-first, then hit%](diagram.svg)

`createServiceWorkerModel()` models the lifecycle (`installing`, `waiting`, `activating`, `activated`) and a cache. `install(version, precacheUrls)` fills the precache, `activate({ skipWaiting })` promotes a waiting worker, and `navigate(url, strategy)` answers with `cache-first`, `network-first` or `stale-while-revalidate`, reporting whether the response came from `cache` or `network`. `hitRatio()` compares hits with misses and `controllingClients()` counts the pages the active worker controls. In the demo, seven navigations with a precache give 5 hits and 2 misses (a 0.71 ratio), and installing v2 leaves it waiting until `skipWaiting` activates it for the 4 controlled clients.

Precaching stores the app shell at install time; runtime caching stores responses as the app requests them, with a strategy per route such as cache-first, network-first or stale-while-revalidate.

The third comparison is about the page itself. `navigations` draws 10,000 loads: 80% on a good network, 12% slow, 5% on lie-fi (connected but never answering, given up after 30 s) and 3% offline; half find the worker stopped, so it needs 60 ms to start, and 20% come after a release the cache does not have yet. Without a service worker the p75 was 419 ms, and 799 loads ended on an error page. Network-first HTML removed the errors by falling back to the cache, but on lie-fi it waited the full 30 s first, so the p99 stayed at 30080 ms; a 3 s timeout before the fallback brought p99 to 3080 ms. Both made good loads slower (p75 453 ms), because the request waited for the worker to start; navigation preload sends the request while the worker boots and gave back the 419 ms. A cache-first app shell answered within 80 ms every time, but 1973 loads got the shell of an older release, against 163 for the network-first strategies, which use the cache only when the network fails.

## The code

- [`createServiceWorkerModel`](service-worker-cache.ts)

## Run it

```bash
npx tsx chapters/part-08/32-service-worker-cache/demo.ts
npx vitest run 32-service-worker-cache
```

<!-- demo-output:start -->
```text
SIMULATION: cache-first navigations + skipWaiting update
[1/3] Cache-first hit ratio
metric          value
--------------  -----
hits            5
misses          2
hit ratio       0.71
active version  v1
[2/3] Version bump
phase              waiting  clients
-----------------  -------  -------
v2 installed       v2       4
after skipWaiting  -        4
[3/3] 10,000 page loads on good, slow, lie-fi and offline networks: how the HTML arrives
HTML strategy                                   p75 ms  p99 ms  error pages  pages from an older release
----------------------------------------------  ------  ------  -----------  ---------------------------
no service worker                               419     30000   799          0
network-first HTML                              453     30080   0            163
network-first, 3 s timeout to cache             453     3080    0            163
network-first, 3 s timeout, navigation preload  419     3080    0            163
cache-first app shell                           80      80      0            1973

RESULT: cache-first hit ratio 0.71 (5h/2m); skipWaiting clients 4.
        SW lifecycle: install → waiting → activate; cache-first serves precache.
        10,000 loads: without a worker 799 error pages; network-first p99 30080 ms; a 3 s timeout 3080 ms; navigation preload p75 419 ms against 453; cache-first shell 80 ms but 1973 pages from an older release.
```
<!-- demo-output:end -->

## Trade-offs

Cache-first gives instant, offline-capable loads for static assets but can serve stale content until the next version activates. Network-first keeps data fresh and falls back to cache offline, at the cost of waiting for the network first. Stale-while-revalidate answers instantly and refreshes behind the scenes. `skipWaiting` activates updates faster but can mix old pages with new worker logic, so Workbox documents prompting the user to reload instead.

For HTML, network-first with a timeout and navigation preload keeps pages current and survives a dead network, at about the cost of no worker at all. Cache-first HTML is the fastest option and the stalest one: it suits an app shell whose data arrives separately, with an update flow that tells the user when a new version is ready.

**Model limits:** a lifecycle and one cache with three strategies; it omits the HTTP cache beneath the service worker, storage quotas and eviction, and update checks. The HTML comparison assumes the cache always holds a shell, gives every worker start 60 ms and times only the HTML, not the data or assets the page loads next.

## How it's done in production

- MDN [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API): scope, registration and the fetch event
- MDN [Using Service Workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers): install, activate and cache management
- web.dev [The service worker lifecycle](https://web.dev/articles/service-worker-lifecycle): why a new version waits
- web.dev [The Offline Cookbook](https://web.dev/articles/offline-cookbook): the strategies this chapter models
- Chrome for Developers [Workbox](https://developer.chrome.com/docs/workbox): the production library for precaching and routing
- MDN [`Cache`](https://developer.mozilla.org/en-US/docs/Web/API/Cache): the storage API a worker reads and writes

## Interview angle

1. How do you serve HTML from a service worker? *Hint:* Network-first with a timeout to the cache: no error pages, p99 3080 ms instead of 30080 ms without the timeout. *Follow-up:* How do you pick the timeout?
2. What is lie-fi, and why does it hurt network-first? *Hint:* The device looks connected but requests never answer, so network-first waits for the browser to give up before it falls back. *Follow-up:* How does a timeout change what the user sees?
3. What does navigation preload fix? *Hint:* The request waits for a stopped worker to start; preload sends it during the boot, bringing p75 back from 453 ms to 419 ms. *Follow-up:* What header tells the server a request is a preload?
4. When is cache-first HTML right? *Hint:* For an app shell whose data loads separately: at most 80 ms on every load, but 1973 of 10,000 loads showed an older release. *Follow-up:* What update UX tells the user a new version is ready?
5. How do you keep API requests out of a cache-first strategy? *Hint:* Route by URL in the fetch handler so `/api` goes network-first or network-only (challenge 2). *Follow-up:* Which API responses are safe to cache, and how would stale-while-revalidate serve them (challenge 1)?
6. What are the risks of `skipWaiting`? *Hint:* The new worker takes over pages that still run old code: the demo activated v2 for 4 open clients at once. *Follow-up:* How do you migrate stored data across versions?
7. How do you version caches and clean up old ones? *Hint:* Name caches by version and delete every cache not on the current list during activate. *Follow-up:* What happens to an open page whose cache is deleted?
8. How does the service worker cache differ from the HTTP cache (chapter 06)? *Hint:* It is code: you decide freshness per route, while the HTTP cache follows response headers; the demo's precache gave a 0.71 hit ratio. *Follow-up:* Which layer would you debug first?

## Red flags

- Caching API responses cache-first so users see old data indefinitely
- Calling skipWaiting without handling pages that still run the old version
- Precaching everything, which makes the first visit and every update heavy
- Never versioning or deleting old caches, so storage grows until it hits the quota or is evicted
- Giving the worker's `importScripts()` files a long HTTP cache lifetime (or the worker script itself, with `updateViaCache: 'all'`)

## Challenges

1. **`createSwrCache`**: return the cached body immediately, and `revalidate(url, body)` updates it for the next navigation.
2. **`createSmartSw`**: a worker that never serves `/api` cache-first, even when the URL was precached.

```bash
npx vitest run --config vitest.challenges.config.ts 32-service-worker-cache
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-08/32-service-worker-cache).

## Go further

- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP cache headers): the layer underneath the service worker
- [Chapter 33](../33-offline-sync-conflicts/) (offline sync and conflicts): what to do with writes made offline
- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): deciding what is worth precaching
- [Chapter 25](../../part-06/25-client-routing/) (client routing): navigation requests versus asset requests
- [Chapter 135](../../part-25/135-browser-incident-response/) (browser incident response): evicting a bad build that a service worker cached
