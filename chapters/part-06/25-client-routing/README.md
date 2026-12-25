# 25 · Client Routing

> Level: L3 · Part 6 · Builds on: 17

> History, match, params, scroll restore, blockers.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/25-client-routing/). Bug cases on this topic: [Back Button Lands at the Top Again](https://frontendcasebook.com/scroll-restoration-client-routing/).
<!-- casebook:end -->

## The problem

A single-page app owns the back button. If it reuses one document for every view, it must rebuild what the browser gives a multi-page site: deep links that open the right screen, scroll position restored on Back, and, from one `beforeunload` handler, a prompt before an unsaved form is thrown away. Get it wrong and users land at the top of a long list after pressing Back, or lose a half-filled form.

## How it works

![Diagram: route, then scroll, then blocker](diagram.svg)

`createRouter(routes)` keeps a history stack of `{ pathname, scrollY, key }` entries and an index. `setScrollY` records the scroll position in the current entry, so the entry you leave keeps it. `navigate` matches the path against compiled patterns such as `/users/:id`, then pushes or replaces. `back` and `forward` move the index, and `getScrollY` reads the `scrollY` stored in the destination entry. `setDirty(true)` makes `navigate` return `blocked` instead of leaving, and an unmatched path returns `not-found`. The demo runs 50 navigations and 50 back steps: params parse 50 of 50 times, all 50 back steps restore the saved scroll, and one more navigation, made after `setDirty(true)`, is blocked.

Route-level state (filters, scroll position, a selected tab) belongs to the route and its URL; a global store suits data that several routes share, such as the signed-in user.

The third comparison follows tabs across releases. A client-routed app loads route chunks lazily, so a tab opened before a release asks later for chunk files named by the old build. `openTabs` opens 2,000 tabs over a week, 30% of them left open for days, with a navigation about every 20 minutes, and 10 releases land during the week. Deleting the old chunks on each release made 810 navigations fail until the user refreshed, yet 36.4% of all 84,178 navigations still ran superseded code, because a tab that had already loaded a route never asks for its chunk again; one tab ran old code 134 h after it was replaced. Reloading automatically when a chunk fails removed the errors and changed nothing else. Keeping old chunks removed failures as well, but left 75.2% of navigations on old code, for up to 158 h. Keeping old chunks and doing a full page load on the first navigation after a release (the app compares a version on each navigation) took 1,512 reloads and left no navigation on superseded code.

## The code

- [`createRouter`](client-routing.ts)

## Run it

```bash
npx tsx chapters/part-06/25-client-routing/demo.ts
npx vitest run 25-client-routing
```

<!-- demo-output:start -->
```text
SIMULATION: 100 navigations — scroll restore, blockers, params
[1/3] History + match
metric                  value
----------------------  -----
history length          2
param parses ok         50
scroll restores (back)  50
blocked dirty nav       1
[2/3] What changed
  Back/forward reuses history entries with saved scrollY.
  Dirty form sets a blocker so navigate returns blocked.
[3/3] 2,000 tabs over a week with 10 releases: what old tabs do with lazy route chunks
after a release                                                     failed navigations  full reloads  navigations on superseded code  longest on superseded code (h)
------------------------------------------------------------------  ------------------  ------------  ------------------------------  ------------------------------
delete old chunks on release                                        810                 810           36.4%                           134
delete old chunks, reload when a chunk fails                        0                   810           36.4%                           134
keep old chunks                                                     0                   0             75.2%                           158
keep old chunks, full load on the first navigation after a release  0                   1512          0.0%                            0

RESULT: params 50/50; scroll restores 50; blocked 1.
        History keeps scroll Y; dirty forms block navigation.
        84178 navigations: deleting old chunks failed 810 and still left 36.4% on superseded code; keeping them 75.2% for up to 158 h; a full load on the first navigation after a release 0.0% for 1512 reloads.
```
<!-- demo-output:end -->

## Trade-offs

Client routing gives instant transitions and shared layout state, but you now own scroll restoration, focus on route change and a loading state for lazy route chunks. A full page load per route is simpler and cache-friendly, and a hybrid keeps content pages server-rendered while using client routing only inside the app shell. Route loaders start data fetching at navigation time to avoid the waterfalls from chapter 07, at the cost of a pending state while each navigation's loaders run.

Long-lived tabs make every release a compatibility problem: old code keeps calling the new API until the tab reloads. Keep old chunks for at least as long as tabs stay open, and turn a release into a full load at the next navigation, where the user is leaving the page anyway.

**Model limits:** a history stack with pattern matching and stored scroll positions; it omits the browser's own scroll restoration, the Navigation API and focus after navigation. The release comparison lets people navigate at night as often as by day, treats every route as one chunk and ignores service workers and HTTP caches that may still hold deleted chunks.

## How it's done in production

- MDN [History API](https://developer.mozilla.org/en-US/docs/Web/API/History_API): `pushState`, `popstate` and what a router builds on
- MDN [`history.scrollRestoration`](https://developer.mozilla.org/en-US/docs/Web/API/History/scrollRestoration): set it to `manual` and the page, not the browser, restores scroll
- React Router [`useBlocker`](https://reactrouter.com/api/hooks/useBlocker): a production take on the dirty-form blocker
- MDN [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API): the newer platform primitive for intercepting navigations
- web.dev [Back/forward cache](https://web.dev/articles/bfcache): Back from another page can restore your whole app from memory without starting it again; in-app navigations never use it

## Interview angle

1. How would you design client routing for a dashboard? *Hint:* Map URLs to route definitions with params, keep history entries with scroll positions and make every screen reachable by URL: the demo parsed params on 50 of 50 navigations. *Follow-up:* How do deep links survive a cold load?
2. What is your scroll restoration strategy? *Hint:* Save `scrollY` in the entry you leave and restore it on back or forward after content renders, as the demo's 50 restores show. *Follow-up:* What if the list height changed meanwhile?
3. How do dirty-form navigation blockers work? *Hint:* Navigation returns blocked while the form is dirty and the UI offers stay, discard or save; `beforeunload` covers tab closes. *Follow-up:* How do you handle the browser's own back button?
4. What happens to open tabs when you release a new build? *Hint:* They keep running old code and later ask for old chunk files: deleting old chunks failed 810 navigations over a week. *Follow-up:* What does the user see when a chunk fails to load?
5. Does reloading on a chunk error solve version skew? *Hint:* It removes the errors, but 36.4% of navigations still ran superseded code, since tabs with routes already loaded never fetch a chunk. *Follow-up:* What breaks when that old code calls a changed API?
6. How would you get old tabs onto the new release? *Hint:* Keep old chunks and do a full page load on the first navigation after a release: 1,512 reloads and no navigation on old code, against 75.2% when old chunks are only kept. *Follow-up:* How does the client learn that a new release exists?
7. How do route loaders compare with fetching inside components? *Hint:* Loaders start fetching at navigation time, so parent and child requests run in parallel (the waterfalls of chapter 07). *Follow-up:* Where do loader errors render?
8. How do nested layouts share chrome between routes? *Hint:* Routes declare a layout chain so shared chrome stays mounted and only the child outlet changes (challenge 1). *Follow-up:* How do parallel routes differ (challenge 2)?

## Red flags

- Remounting the whole app on every route change and losing component state
- Pushing a history entry for every filter change so Back becomes unusable
- No loading or error UI while a lazy route chunk downloads
- Restoring scroll before the content has rendered, so the page jumps
- Blocking navigation with no way to save or discard

## Challenges

1. **`createNestedRouter`**: match a path to a chain of `layouts` plus the leaf route, so each parent layout renders a child outlet.
2. **`createParallelRouter`**: resolve named slots such as `primary` and `aside` from one navigation with `slot(name)`.

```bash
npx vitest run --config vitest.challenges.config.ts 25-client-routing
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-06/25-client-routing).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): per-route chunks and preload on hover
- [Chapter 07](../../part-02/07-request-waterfalls/) (request waterfalls): route loaders versus fetch-on-render
- [Chapter 26](../26-ssr-hydration/) (SSR and hydration): server HTML for the first view, and what hydrating it costs
- [Chapter 21](../../part-04/21-accessible-patterns/) (accessible patterns): moving and restoring focus, and live-region announcements
