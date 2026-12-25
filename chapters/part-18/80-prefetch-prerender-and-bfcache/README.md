# 80 · Prefetch, Prerender and the Back/Forward Cache

> Level: L4 · Part 18 · Builds on: 17, 25

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/80-prefetch-prerender-and-bfcache/). Bug cases on this topic: [Prefetch Hints Without Waste](https://frontendcasebook.com/prefetch-vs-preload/).
<!-- casebook:end -->

## The problem

Every page on a 40-page site takes 450 ms to load after a click. One proposal prefetches every link in the viewport, which makes most navigations fast but downloads 850 KB per navigation that nobody uses: on a metered phone plan that is the user's money. Another proposal prerenders the next page, which is nearly instant when the guess is right and wasted work when it is wrong. And the back button, which should be the fastest navigation of all, reloads the page every time in desktop Firefox, because an analytics script listens for `unload`.

## How it works

![Diagram: navigation predictor, then prefetch and prerender, then back/forward cache](diagram.svg)

`makeSite` builds 40 pages with 8 links each and popularity that falls off with rank; `browse` walks 10,000 navigations, 90% of them through a link and 85% of those clicks preceded by a hover. A miss costs 450 ms, a prefetched page 120 ms (the document is cached but must still render), and a prerendered page 15 ms. Prefetching every link in the viewport speeds up 91.8% of navigations to a mean of 147 ms but wastes 850 KB a navigation. Prefetching on hover after a 65 ms dwell gets a head start of 80 to 400 ms on 76.4% of navigations for 120 KB of waste from hovers that do not become clicks: a mean of 273 ms. Prefetching the 2 most likely next pages speeds up 54.7% for 174 KB; prerendering the single most likely page is nearly instant on the 41.3% it guesses right but wastes 235 KB, because a wrong prerender throws away a whole rendered page.

`backNavigations` checks what the browser's back/forward cache needs. A page with no blockers is restored from memory, frozen JavaScript and all, in 10 ms; an `unload` listener, `Cache-Control: no-store` on the HTML, or a WebSocket left open each make it ineligible in desktop Firefox, and every back navigation reloads at 453 ms. Chrome no longer fires `unload` by default, admits `no-store` pages with exceptions such as a cookie change, and since Chrome 149 closes an open WebSocket instead of refusing the page.

**Restored but out of date.** A restored page comes back exactly as the user left it, so data that changed in the meantime is still on screen. `backTrips` sends the user away for 5 to 60 s on 70% of trips and 1 to 10 minutes on the rest, from a product list whose data changes on average every 5 minutes (both model assumptions). `restoreRun` charges 150 ms and 8 KB to refetch the list's data against the model's 450 ms and 120 KB to reload the page, and reports when the screen stops changing. Over 2000 back navigations, restoring and refreshing nothing settled in 10 ms but left 24.1% of them showing outdated data. Not caching the page fixed that at 450 ms and 120 KB a visit, and calling `location.reload()` in `pageshow` was worse, 460 ms, because it pays for the restore and then the reload. Refetching the data in every `pageshow` settled in 46.1 ms on average for 8 KB and left nothing outdated. Refetching only after 60 s away cut the transfer to 2.3 KB but left 7.2% outdated, because data also changes during short trips.

## The code

- [`makeSite`, `pick`](prefetch-prerender-and-bfcache.ts): a site of linked pages with skewed popularity
- [`browse`, `LATENCY`, `KB`](prefetch-prerender-and-bfcache.ts): hit rate, waste and navigation time by prefetch policy
- [`bfcacheEligible`, `backNavigations`](prefetch-prerender-and-bfcache.ts): which pages the back/forward cache can restore
- [`backTrips`, `RESTORES`, `restoreRun`](prefetch-prerender-and-bfcache.ts): what a restored page shows when its data changed while the user was away

## Run it

```bash
npx tsx chapters/part-18/80-prefetch-prerender-and-bfcache/demo.ts
npx vitest run 80-prefetch-prerender-and-bfcache
```

<!-- demo-output:start -->
```text
MODEL: 10000 navigations on a 40-page site with 8 links per page; 90% follow a link, 85% of clicks are preceded by a hover
[1/3] Prefetch and prerender policies
policy                                 navigations sped up  wasted transfer per navigation  mean navigation time
-------------------------------------  -------------------  ------------------------------  --------------------
no prefetch                            0.0%                 0 KB                            450 ms
prefetch every link in the viewport    91.8%                850 KB                          147 ms
prefetch on hover (65 ms)              76.4%                120 KB                          273 ms
prefetch the 2 most likely next pages  54.7%                174 KB                          269 ms
prerender the most likely next page    41.3%                235 KB                          271 ms
[2/3] 2000 back and forward navigations to a page in desktop Firefox, by what the page does
page                                   restored from the back/forward cache  mean back navigation
-------------------------------------  ------------------------------------  --------------------
no blockers                            100%                                  10 ms
an unload listener (analytics beacon)  0%                                    453 ms
Cache-Control: no-store on the HTML    0%                                    453 ms
a WebSocket left open                  0%                                    453 ms
[3/3] Restored but out of date: 2000 back navigations to a product list whose data changes every 5 minutes on average, after 5 s to 10 min away
on a restore                                          screen settled after  left showing outdated data  transfer per back navigation
----------------------------------------------------  --------------------  --------------------------  ----------------------------
not cached: every back navigation reloads             450 ms                0%                          120 KB
restored, nothing refreshed                           10 ms                 24.1%                       0 KB
restored, then location.reload() in pageshow          460 ms                0%                          120 KB
restored, data refetched in pageshow after 60 s away  35.3 ms               7.2%                        2.3 KB
restored, data refetched in every pageshow            46.1 ms               0%                          8 KB

RESULT: mean navigation 450 ms with no prefetch; every link 147 ms wasting 850 KB a navigation, hover 273 ms wasting 120 KB, top 2 269 ms, prerender 271 ms wasting 235 KB.
        back navigations restore from the back/forward cache 100% of the time with no blockers and 0% with an unload listener (10 ms against 453 ms).
        restored product list: nothing refreshed 10 ms but 24.1% left outdated; refetch in every pageshow 46.1 ms and 8 KB, 0% outdated; after 60 s away 7.2% outdated; location.reload() 460 ms and 120 KB, slower than not caching (450 ms).
```
<!-- demo-output:end -->

## Trade-offs

Speculation trades bandwidth, server load and battery for latency, so the policy should match how sure you are: prerender only with high confidence (a dominant next step, or a press that has already started), prefetch on hover or press for the general case, and skip both when the user has asked to save data. Prerendered pages run their JavaScript before the user sees them, so analytics, ads and anything with side effects must wait until the page is actually shown. A `rel="prefetch"` response must be cacheable for the navigation to use it (speculation rules keep their own copy in memory), and personalised pages can leak or go stale. The back/forward cache costs nothing to use, but pages must avoid `unload` (use `pagehide`), avoid `no-store` unless the page really holds secrets, close connections in `pagehide` and refresh stale data in `pageshow`.

When a restored page can be out of date, refresh the data rather than give up the cache: in `pageshow`, when `event.persisted` is true, refetch what the page shows, as [web.dev's update data after restore](https://web.dev/articles/bfcache#update-data-after-restore) suggests. A refetch costs a fraction of a reload (8 KB against 120 KB in the model) and the page is on screen at once. Opting out of the cache or reloading in `pageshow` buys the same freshness with a full page load every time, and a time threshold saves bytes only by leaving short trips outdated. Opt out when the page holds secrets, not because its data changes.

**Model limits:** latencies are fixed numbers, every page weighs the same, popularity is the same from every page, hovers are random rather than tracked, prefetches always finish before the click when they start early enough, and the back/forward cache has no memory limit or timeout. Real browsers also limit concurrent speculations and evict cached pages under memory pressure. The restore comparison invents how long users stay away and how often the data changes, gives every refetch a fixed 150 ms and 8 KB that always succeeds, does not count the moment of outdated data a refetch replaces, and keeps every page in the cache however long the user is away.

## How it's done in production

- [MDN: Speculation Rules API](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API) and [Chrome: prerender pages](https://developer.chrome.com/docs/web-platform/prerender-pages): declarative prefetch and prerender with eagerness levels
- [MDN: `rel="prefetch"`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/prefetch): the older resource hint for low-priority fetches
- [instant.page](https://instant.page/) and [quicklink](https://github.com/GoogleChromeLabs/quicklink): prefetch on hover, and prefetch links in the viewport during idle time
- [web.dev: back/forward cache](https://web.dev/articles/bfcache) and [Chrome DevTools: test the back/forward cache](https://developer.chrome.com/docs/devtools/application/back-forward-cache): what blocks it and how to check
- [Chrome: deprecating the unload event](https://developer.chrome.com/docs/web-platform/deprecating-unload) and [MDN: `pagehide`](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event): the replacement for unload handlers
- [MDN: `NotRestoredReasons`](https://developer.mozilla.org/en-US/docs/Web/API/NotRestoredReasons): reporting why a page was not restored from the field

## Interview angle

1. How would you choose between prefetching every visible link and prefetching on hover? *Hint:* Every link made navigations 147 ms but wasted 850 KB each; hover reached 273 ms for 120 KB, so the trade is bandwidth against latency. *Follow-up:* How does Save-Data change the policy?
2. When is prerendering worth its cost? *Hint:* Only when the guess is very likely right: it was 15 ms on hits but wasted 235 KB a navigation because a wrong guess throws away a rendered page. *Follow-up:* What must a prerendered page avoid doing?
3. Why does a back navigation reload instead of restoring instantly? *Hint:* In desktop Firefox, an unload listener, Cache-Control no-store or an open WebSocket makes the page ineligible for the back/forward cache: 453 ms against 10 ms. *Follow-up:* How do you find out which one in the field?
4. How do you replace an unload handler that sends analytics? *Hint:* Send from `pagehide` or when visibility becomes hidden, with `sendBeacon` or a keepalive fetch. *Follow-up:* What changes for a page that is restored and shown again?
5. What breaks when a page comes back from the back/forward cache? *Hint:* Timers and data are frozen and closed connections stay closed: with data changing every 5 minutes, 24.1% of 2000 restores showed outdated data when nothing was refreshed. *Follow-up:* How would you test that?
6. How would a prefetched page be wasted even when the user clicks it? *Hint:* With `rel="prefetch"`, a response that is not cacheable or varies on something that changed is fetched again; Chrome drops a speculation rules prefetch after 5 minutes. *Follow-up:* How do you prefetch a personalised page safely?
7. A restored page shows outdated prices: why not reload it in `pageshow`? *Hint:* The reload settled at 460 ms and 120 KB, slower than not caching (450 ms); refetching the data when `persisted` is true settled at 46.1 ms for 8 KB with 0% outdated. *Follow-up:* What does skipping the refetch after short trips (under 60 s) save, and what does it cost?
8. How would you measure whether speculation helped? *Hint:* Compare navigation timing for speculated and normal navigations in the field, and track wasted bytes alongside the hit rate. *Follow-up:* What would make you turn it off?

## Red flags

- Prefetching every link on page load with no budget
- Prerendering pages that fire analytics or change state on load
- An `unload` listener anywhere on the page, including in third-party scripts
- `Cache-Control: no-store` on every HTML response by default: Firefox, and Safari over HTTPS, then never restore the page, and Chrome drops it after 3 minutes or on any cookie change
- Ignoring the user's Save-Data preference

## Challenges

1. **`createIntentPrefetcher`**: prefetch a link after the pointer dwells on it for 65 ms or immediately on press, each link once, within a budget, and only on press when Save-Data is on.
2. **`bfcacheBlockers`**: list every reason a page would not be restored from the back/forward cache: unload listeners, `no-store` in any header casing, open WebSockets and WebRTC connections, and IndexedDB transactions in progress.

```bash
npx vitest run --config vitest.challenges.config.ts 80-prefetch-prerender-and-bfcache
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-18/80-prefetch-prerender-and-bfcache).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): the route chunks a prefetch loads
- [Chapter 25](../../part-06/25-client-routing/) (client routing): navigation inside a single-page app
- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): how navigation speed shows up in LCP
- [Chapter 79](../79-rsc-and-islands/) (server components and islands): streaming the page a prefetch or prerender fetches
