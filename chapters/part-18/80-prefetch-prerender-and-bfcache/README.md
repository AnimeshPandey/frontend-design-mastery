# 80 · Prefetch, Prerender and the Back/Forward Cache

> Level: L4 · Part 18 · Builds on: 17, 25

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/80-prefetch-prerender-and-bfcache/). Bug cases on this topic: [Prefetch Hints Without Waste](https://frontendcasebook.com/prefetch-vs-preload/).
<!-- casebook:end -->

## The problem

Every page on a 40-page site takes 450 ms to load after a click. One proposal prefetches every link in the viewport, which makes most navigations fast but downloads 850 KB per navigation that nobody uses: on a metered phone plan that is the user's money. Another proposal prerenders the next page, which is nearly instant when the guess is right and wasted work when it is wrong. And the back button, which should be the fastest navigation of all, reloads the page every time, because an analytics script listens for `unload`.

## How it works

![Diagram](diagram.svg)

`makeSite` builds 40 pages with 8 links each and popularity that falls off with rank; `browse` walks 10,000 navigations, 90% of them through a link and 85% of those clicks preceded by a hover. A miss costs 450 ms, a prefetched page 120 ms (the document is cached but must still render), and a prerendered page 15 ms. Prefetching every link in the viewport speeds up 91.8% of navigations to a mean of 147 ms but wastes 850 KB a navigation. Prefetching on hover after a 65 ms dwell gets a head start of 80 to 400 ms on 76.4% of navigations for 120 KB of waste from hovers that do not become clicks: a mean of 273 ms. Prefetching the 2 most likely next pages speeds up 54.7% for 174 KB; prerendering the single most likely page is nearly instant on the 41.3% it guesses right but wastes 235 KB, because a wrong prerender throws away a whole rendered page.

`backNavigations` checks what the browser's back/forward cache needs. A page with no blockers is restored from memory, frozen JavaScript and all, in 10 ms; an `unload` listener, `Cache-Control: no-store` on the HTML, or a WebSocket left open each make it ineligible, and every back navigation reloads at 453 ms.

## The code

- [`makeSite`, `pick`](prefetch-prerender-and-bfcache.ts): a site of linked pages with skewed popularity
- [`browse`, `LATENCY`, `KB`](prefetch-prerender-and-bfcache.ts): hit rate, waste and navigation time by prefetch policy
- [`bfcacheEligible`, `backNavigations`](prefetch-prerender-and-bfcache.ts): which pages the back/forward cache can restore

## Run it

```bash
npx tsx chapters/part-18/80-prefetch-prerender-and-bfcache/demo.ts
npx vitest run 80-prefetch-prerender-and-bfcache
```

<!-- demo-output:start -->
```text
MODEL: 10000 navigations on a 40-page site with 8 links per page; 90% follow a link, 85% of clicks are preceded by a hover
[1/2] Prefetch and prerender policies
policy                                 navigations sped up  wasted transfer per navigation  mean navigation time
-------------------------------------  -------------------  ------------------------------  --------------------
no prefetch                            0.0%                 0 KB                            450 ms
prefetch every link in the viewport    91.8%                850 KB                          147 ms
prefetch on hover (65 ms)              76.4%                120 KB                          273 ms
prefetch the 2 most likely next pages  54.7%                174 KB                          269 ms
prerender the most likely next page    41.3%                235 KB                          271 ms
[2/2] 2000 back and forward navigations to a page, by what the page does
page                                   restored from the back/forward cache  mean back navigation
-------------------------------------  ------------------------------------  --------------------
no blockers                            100%                                  10 ms
an unload listener (analytics beacon)  0%                                    453 ms
Cache-Control: no-store on the HTML    0%                                    453 ms
a WebSocket left open                  0%                                    453 ms

RESULT: mean navigation 450 ms with no prefetch; every link 147 ms wasting 850 KB a navigation, hover 273 ms wasting 120 KB, top 2 269 ms, prerender 271 ms wasting 235 KB.
        back navigations restore from the back/forward cache 100% of the time with no blockers and 0% with an unload listener (10 ms against 453 ms).
```
<!-- demo-output:end -->

## Trade-offs

Speculation trades bandwidth, server load and battery for latency, so the policy should match how sure you are: prerender only with high confidence (a dominant next step, or a press that has already started), prefetch on hover or press for the general case, and skip both when the user has asked to save data. Prerendered pages run their JavaScript before the user sees them, so analytics, ads and anything with side effects must wait until the page is actually shown. Prefetched responses must be cacheable for the navigation to use them, and personalised pages can leak or go stale. The back/forward cache costs nothing to use, but pages must avoid `unload` (use `pagehide`), avoid `no-store` unless the page really holds secrets, close connections in `pagehide` and refresh stale data in `pageshow`.

**Model limits:** latencies are fixed numbers, every page weighs the same, popularity is the same from every page, hovers are random rather than tracked, prefetches always finish before the click when they start early enough, and the back/forward cache has no memory limit or timeout. Real browsers also limit concurrent speculations and evict cached pages under memory pressure.

## How it's done in production

- [MDN: Speculation Rules API](https://developer.mozilla.org/en-US/docs/Web/API/Speculation_Rules_API) and [Chrome: prerender pages](https://developer.chrome.com/docs/web-platform/prerender-pages): declarative prefetch and prerender with eagerness levels
- [MDN: `rel="prefetch"`](https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/rel/prefetch): the older resource hint for low-priority fetches
- [instant.page](https://instant.page/) and [quicklink](https://github.com/GoogleChromeLabs/quicklink): prefetch on hover, and prefetch links in the viewport during idle time
- [web.dev: back/forward cache](https://web.dev/articles/bfcache) and [Chrome DevTools: test the back/forward cache](https://developer.chrome.com/docs/devtools/application/back-forward-cache): what blocks it and how to check
- [Chrome: deprecating the unload event](https://developer.chrome.com/docs/web-platform/deprecating-unload) and [MDN: `pagehide`](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event): the replacement for unload handlers
- [MDN: `NotRestoredReasons`](https://developer.mozilla.org/en-US/docs/Web/API/NotRestoredReasons): reporting why a page was not restored from the field

## Interview angle

1. How would you choose between prefetching every visible link and prefetching on hover? *Hint:* Every link made navigations 147 ms but wasted 850 KB each; hover reached 273 ms for 120 KB, so the trade is bandwidth against latency. *Follow-up:* How does Save-Data change the policy?
2. When is prerendering worth its cost? *Hint:* Only when the guess is very likely right: it was 15 ms on hits but wasted 235 KB a navigation because a wrong guess throws away a rendered page. *Follow-up:* What must a prerendered page avoid doing?
3. Why does a back navigation reload instead of restoring instantly? *Hint:* An unload listener, Cache-Control no-store or an open WebSocket makes the page ineligible for the back/forward cache: 453 ms against 10 ms. *Follow-up:* How do you find out which one in the field?
4. How do you replace an unload handler that sends analytics? *Hint:* Send from `pagehide` or when visibility becomes hidden, with `sendBeacon` or a keepalive fetch. *Follow-up:* What changes for a page that is restored and shown again?
5. What breaks when a page comes back from the back/forward cache? *Hint:* Timers, connections and data are frozen in the state they were in, so the page must refresh stale data and reconnect in `pageshow` when `persisted` is true. *Follow-up:* How would you test that?
6. How would a prefetched page be wasted even when the user clicks it? *Hint:* If the response is not cacheable, or varies on something that changed, the navigation fetches again. *Follow-up:* How do you prefetch a personalised page safely?
7. How do you decide which pages to speculate on in a single-page app? *Hint:* Use analytics on real next-page transitions, code-split route chunks (chapter 17), and prefetch the route's code and data on intent. *Follow-up:* How do you stop prefetch from competing with the current page's requests?
8. How would you measure whether speculation helped? *Hint:* Compare navigation timing for speculated and normal navigations in the field, and track wasted bytes alongside the hit rate. *Follow-up:* What would make you turn it off?

## Red flags

- Prefetching every link on page load with no budget
- Prerendering pages that fire analytics or change state on load
- An `unload` listener anywhere on the page, including in third-party scripts
- `Cache-Control: no-store` on every HTML response by default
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
