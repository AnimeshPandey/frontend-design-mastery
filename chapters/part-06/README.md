# Part 6: App architecture and realtime

Chapters 25 to 28. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 25 | [25 · Client Routing](25-client-routing/) | params 50/50; scroll restores 50; blocked 1. |
| 26 | [26 · SSR & Hydration](26-ssr-hydration/) | Date.now → 1 mismatch(es); stable → 0; random×10 → 10. |
| 27 | [27 · Web Workers](27-web-workers/) | main blocked 220ms; worker main blocked 2ms. |
| 28 | [28 · Realtime Transport](28-realtime-transport/) | naive opens 20; backoff opens 4; SSE replay 2. |
