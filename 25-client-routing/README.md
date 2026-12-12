# 25 · Client Routing

> Level: L3 · Part 6 · Builds on: 17

> History, match, params, scroll restore, blockers.

## The problem

A single-page app owns the back button. If it reuses one document for every view, it must rebuild what the browser gives a multi-page site for free: deep links that open the right screen, scroll position restored on Back, and a prompt before an unsaved form is thrown away. Get it wrong and users land at the top of a long list after pressing Back, or lose a half-filled form.

## How it works

![Diagram](../assets/25-client-routing.svg)

`createRouter(routes)` keeps a history stack of `{ pathname, scrollY, key }` entries and an index. `navigate` matches the path against compiled patterns such as `/users/:id`, saves the current scroll position into the entry you are leaving, then pushes or replaces. `back` and `forward` move the index and return the stored `scrollY` for the destination. `setDirty(true)` makes `navigate` return `blocked` instead of leaving, and an unmatched path returns `not-found`. The demo runs 100 navigations: params parse 50 of 50 times, 50 back steps restore scroll, and one dirty navigation is blocked.

Route-level state (filters, scroll position, a selected tab) belongs to the route and its URL; a global store suits data that several routes share, such as the signed-in user.

## The code

- [`createRouter`](client-routing.ts)

## Run it

```bash
npx tsx 25-client-routing/demo.ts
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
[3/3] What the numbers mean
  Sample match /users/42 → name=user id=42

RESULT: params 50/50; scroll restores 50; blocked 1.
        History keeps scroll Y; dirty forms block navigation.
```
<!-- demo-output:end -->

## Trade-offs

Client routing gives instant transitions and shared layout state, but you now own scroll restoration, focus on route change and a loading state for lazy route chunks. A full page load per route is simpler and cache-friendly, and a hybrid keeps content pages server-rendered while using client routing only inside the app shell. Route loaders start data fetching at navigation time to avoid the waterfalls from chapter 07, at the cost of a pending state on every navigation.

**Model limits:** a history stack with pattern matching and stored scroll positions; it omits the browser's own scroll restoration, the Navigation API, lazy route loading and focus after navigation.

## How it's done in production

- MDN [History API](https://developer.mozilla.org/en-US/docs/Web/API/History_API): `pushState`, `popstate` and what a router builds on
- MDN [`history.scrollRestoration`](https://developer.mozilla.org/en-US/docs/Web/API/History/scrollRestoration): turn off the browser's guess and restore scroll yourself
- React Router [`useBlocker`](https://reactrouter.com/api/hooks/useBlocker): a production take on the dirty-form blocker
- MDN [Navigation API](https://developer.mozilla.org/en-US/docs/Web/API/Navigation_API): the newer platform primitive for intercepting navigations
- web.dev [Back/forward cache](https://web.dev/articles/bfcache): why pages restored from bfcache skip your router entirely

## Interview angle

1. How would you design client routing for a dashboard application? *Hint:* Map URLs to route definitions with params, keep history entries with scroll positions, and make every screen reachable by URL. *Follow-up:* How do deep links survive a cold load?
2. What is your scroll restoration strategy? *Hint:* Save scrollY in each history entry before leaving and restore it on back or forward after content renders, as the demo's 50 restores show. *Follow-up:* What do you do when the list height changed meanwhile?
3. How do route loaders compare with fetching inside components? *Hint:* Loaders start data fetching at navigation time, so parent and child requests run in parallel instead of after each render. *Follow-up:* Where do loader errors render?
4. How do you code-split per route without showing blank screens? *Hint:* Preload the likely next chunk on hover or idle and keep the previous view or a skeleton visible while the chunk loads. *Follow-up:* What if the chunk fails to load?
5. How do dirty-form navigation blockers work? *Hint:* Mark the form dirty, have navigate return blocked and let the UI offer stay, discard or save; also guard beforeunload for tab closes. *Follow-up:* How do you handle the browser's own back button?
6. How do nested layouts share chrome between routes? *Hint:* Routes declare a layout chain, so shared chrome stays mounted and only the child outlet changes. *Follow-up:* How do layouts affect focus on navigation?
7. How do you choose between MPA, SPA and a hybrid? *Hint:* Choose MPA for content and SEO, SPA for app-like state and transitions, and a hybrid when a content shell wraps an interactive app. *Follow-up:* What would push you from SPA to hybrid?
8. How should the back button behave with modal routes? *Hint:* Opening a modal pushes a history entry so Back closes it, and a cold load of that URL shows the modal over its background route. *Follow-up:* What does Forward do after Back closed the modal?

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

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/25-client-routing).

## Go further

- [Chapter 17](../17-code-splitting/) (code splitting): per-route chunks and preload on hover
- [Chapter 07](../07-request-waterfalls/) (request waterfalls): route loaders versus fetch-on-render
- [Chapter 26](../26-ssr-hydration/) (SSR and hydration): what the server must know about the route
- [Chapter 21](../21-accessible-patterns/) (accessible patterns): move focus to the new view after navigation
