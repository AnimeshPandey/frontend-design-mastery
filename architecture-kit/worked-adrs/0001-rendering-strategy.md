# ADR 0001: Static pages with islands for product and category pages

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** web platform team, catalog team
- **Consulted:** SEO, performance guild

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Product and category pages are a client-rendered SPA. They are mostly static content with a few interactive parts: the gallery, the variant picker, add to cart and reviews. Fully hydrating a page like this ships 327 KB of JavaScript, hydrates 1220 nodes and costs 445 ms of main-thread time (chapter 79). Search traffic lands on these pages, and LCP at the 75th percentile misses the 2.5 s target on mid-range phones (chapter 20). Three teams ship to these pages every week. The account area and checkout are interactive throughout and are not part of this decision.

## Options considered

The weighted matrix from chapter 84 scored the four candidates on performance, SEO, interactivity, team familiarity and cost.

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (client-rendered SPA) | none | 445 ms of hydration-equivalent work, weakest SEO; matrix score 3.65 | low | two-way |
| SSR with full hydration | medium: server runtime, hydration-safe code (chapter 26) | faster first paint, same 327 KB and 445 ms; matrix 3.70 | medium | two-way per route |
| Static pages + islands | medium: split the page into islands | 106 KB, 160 nodes, 109 ms; matrix 3.80 | medium: interactions that span islands are harder | two-way per route |
| Server components with streaming | high: new framework model, client boundaries | 211 KB, 160 nodes, 192 ms; shell at 40 ms, details at 120 ms instead of 900 ms; matrix 3.50 | high: 3 of 8 props in our sample cannot cross a client boundary | one-way for the app shell |

## Decision

Render product and category pages as static HTML with islands for the gallery, variant picker, cart button and reviews. The main reason is the main-thread cost: 109 ms against 445 ms. We give up the most familiar model. The matrix margin is thin: moving the team-familiarity weight by +0.036 hands the win to SSR with hydration, so this decision rests on that weight (chapter 84).

## Consequences

- Shoppers on slow phones get interactive pages sooner, and crawlers get complete HTML.
- State shared across islands, such as the cart count, needs one store that every island subscribes to (chapter 42). Nothing may live in a parent component.
- Teams learn the island boundary rule: props crossing it must be serialisable (chapter 79).
- The web platform team owns the island build and a page template; the catalog team migrates routes one at a time behind a flag (chapter 67).

## Fitness function

- A JavaScript budget of 120 KB per product route, checked on every pull request. CI takes the median of 15 runs, which caught 82.4% of 5% regressions with 4.1% false alarms (chapter 55).
- LCP and INP at the 75th percentile per route from field data, with an alert when either is over target for 7 days (chapter 20).
- Zero hydration mismatches in the end-to-end suite (chapter 26).

## Revisit when

- More than a third of the product page becomes interactive, for example configurators or live inventory.
- Team familiarity changes enough to move the matrix. A shift of 0.036 in that weight is enough.
- Our framework makes server components the default and closes the serialisation gaps.
