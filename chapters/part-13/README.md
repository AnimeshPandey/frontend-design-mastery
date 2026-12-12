# Part 13: Client state and data

Chapters 42 to 48. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 42 | [42 · State Taxonomy & Ownership](42-state-taxonomy-and-ownership/) | copied state 4 desyncs over 40 actions, stale after 39; one owner + selectors 0. |
| 43 | [43 · Reactivity Models](43-reactivity-models/) | one leaf: top-down 1000 renders, dirty checking 2000 evals, signals 1 effect run. |
| 44 | [44 · State Machines & Statecharts](44-state-machines-and-statecharts/) | boolean flags 4 impossible combinations over 10,000 events; machine 0. |
| 45 | [45 · Forms & Validation](45-forms-and-validation/) | 200 renders per keystroke vs 1; stale async results 5280 of 10000 vs 0. |
| 46 | [46 · Query Cache & Invalidation](46-query-cache-and-invalidation/) | no invalidation 8 of 12 screens stale; tags 0 stale, 58 refetches; everything 240. |
| 47 | [47 · API Styles & BFF](47-api-styles-and-bff/) | REST 7 requests, 3 round trips; GraphQL and BFF 1; N+1 51 calls vs 2 batched. |
| 48 | [48 · URL State & Deep Linking](48-url-state-and-deep-linking/) | shared links reproduced 0 vs 100 of 100; history entries 40 vs 1. |
