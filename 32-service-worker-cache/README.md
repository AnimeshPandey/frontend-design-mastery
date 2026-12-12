# 32 · Service Worker Cache

> Level: L4 · Part 8 · Builds on: 06

> Cache-first hit ratio; skipWaiting lifecycle.

## The problem

A site that must open offline or on a flaky network cannot rely on the HTTP cache alone. A service worker sits between the page and the network, so it can answer from its own cache, but it has a lifecycle of its own: a new version installs, waits until old clients close, then activates. Get the strategy or the update flow wrong and users are stranded on stale code, or served stale API data.

## How it works

![Diagram](../assets/32-service-worker-cache.svg)

`createServiceWorkerModel()` models the lifecycle (`installing`, `waiting`, `activating`, `activated`) and a cache. `install(version, precacheUrls)` fills the precache, `activate({ skipWaiting })` promotes a waiting worker, and `navigate(url, strategy)` answers with `cache-first`, `network-first` or `stale-while-revalidate`, reporting whether the response came from `cache` or `network`. `hitRatio()` compares hits with misses and `controllingClients()` counts the pages the active worker controls. In the demo, seven navigations with a precache give 5 hits and 2 misses (a 0.71 ratio), and installing v2 leaves it waiting until `skipWaiting` activates it for the 4 controlled clients.

Precaching stores the app shell at install time; runtime caching stores responses as the app requests them, with a strategy per route such as cache-first, network-first or stale-while-revalidate.

## The code

- [`createServiceWorkerModel`](service-worker-cache.ts)

## Run it

```bash
npx tsx 32-service-worker-cache/demo.ts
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
[3/3] What the numbers mean
  Precache hits raise ratio; skipWaiting activates the waiting worker.

RESULT: cache-first hit ratio 0.71 (5h/2m); skipWaiting clients 4.
        SW lifecycle: install → waiting → activate; cache-first serves precache.
```
<!-- demo-output:end -->

## Trade-offs

Cache-first gives instant, offline-capable loads for static assets but can serve stale content until the next version activates. Network-first keeps data fresh and falls back to cache offline, at the cost of waiting for the network first. Stale-while-revalidate answers instantly and refreshes behind the scenes. `skipWaiting` activates updates faster but can mix old pages with new worker logic, so many apps prompt the user to reload instead.

**Model limits:** a lifecycle and one cache with three strategies; it omits the HTTP cache beneath the service worker, navigation preload, storage quotas and eviction, and periodic update checks.

## How it's done in production

- MDN [Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API): scope, registration and the fetch event
- MDN [Using Service Workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers): install, activate and cache management
- web.dev [The service worker lifecycle](https://web.dev/articles/service-worker-lifecycle): why a new version waits
- web.dev [The Offline Cookbook](https://web.dev/articles/offline-cookbook): the strategies this chapter models
- Chrome for Developers [Workbox](https://developer.chrome.com/docs/workbox): the production library for precaching and routing
- MDN [`Cache`](https://developer.mozilla.org/en-US/docs/Web/API/Cache): the storage API a worker reads and writes

## Interview angle

1. How large should a precache budget be, and what goes in it? *Hint:* Precache only the shell and critical assets that make the first offline load work, since every byte is paid on install and on each update. *Follow-up:* What do you do when the budget is exceeded?
2. How do you keep API requests out of a cache-first strategy? *Hint:* Route by URL in the fetch handler so /api uses network-first or network-only, and never match it with the static asset rule. *Follow-up:* How do you handle an API response that is safe to cache?
3. What update and reload UX do you give users when a new worker is waiting? *Hint:* Detect the waiting worker, tell the user an update is ready and reload on their consent instead of swapping code under a running page. *Follow-up:* What if the user never reloads?
4. What does a service worker's scope allow, and what security limits apply? *Hint:* A worker controls pages under its scope and requires HTTPS, and a compromised one can intercept every request, so keep the script and scope tight. *Follow-up:* Why must the script URL not be cached for long?
5. How does a service worker cache differ from the HTTP cache (chapter 06)? *Hint:* It is programmable and ignores header rules, so you decide freshness in code, while the HTTP cache follows response headers. *Follow-up:* Which layer would you debug first?
6. What are the risks of skipWaiting? *Hint:* It activates the new worker while old pages still run old code, which can break assumptions between page and worker. *Follow-up:* How would you migrate stored data safely across versions?
7. How do you version caches and clean up old ones? *Hint:* Name caches with a version, and on activate delete every cache that is not in the current allowlist. *Follow-up:* What happens to open pages when their cache is deleted?
8. How do you measure cache hit ratio in practice? *Hint:* Count hits and misses in the fetch handler and report them, as the demo does with 5 hits and 2 misses for a 0.71 ratio. *Follow-up:* How would you segment the ratio by strategy?

## Red flags

- Caching API responses cache-first so users see old data indefinitely
- Calling skipWaiting without handling pages that still run the old version
- Precaching everything, which makes the first visit and every update heavy
- Never versioning or deleting old caches, so storage grows until eviction
- Giving the service worker script itself a long HTTP cache lifetime

## Challenges

1. **`createSwrCache`**: return the cached body immediately, and `revalidate(url, body)` updates it for the next navigation.
2. **`createSmartSw`**: a worker that never serves `/api` cache-first, even when the URL was precached.

```bash
npx vitest run --config vitest.challenges.config.ts 32-service-worker-cache
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/32-service-worker-cache).

## Go further

- [Chapter 06](../06-http-cache-headers/) (HTTP cache headers): the layer underneath the service worker
- [Chapter 33](../33-offline-sync-conflicts/) (offline sync and conflicts): what to do with writes made offline
- [Chapter 17](../17-code-splitting/) (code splitting): deciding what is worth precaching
- [Chapter 25](../25-client-routing/) (client routing): navigation requests versus asset requests
- [Chapter 135](../135-browser-incident-response/) (browser incident response): evicting a bad build that a service worker cached
