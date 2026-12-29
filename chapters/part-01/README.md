# Part 1: Scheduling and the main thread

Chapters 01 to 05, 170 and 188. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 01 | [01 · Debounce & Throttle](01-debounce-throttle/) | raw 200 calls; debounce 300 ms → 1; throttle 100 ms → 21. |
| 02 | [02 · Event Loop](02-event-loop/) | classic order: sync → promise-then → timeout-0. |
| 03 | [03 · Critical Rendering Path](03-critical-rendering-path/) | blocking CSS → FCP 210 ms; without CSS → FCP 100 ms. |
| 04 | [04 · Layout Thrashing](04-layout-thrashing/) | interleaved 500 layouts; batched 1 layout. |
| 05 | [05 · Long Tasks & Yield](05-long-tasks-and-yield/) | processAll max span 10000 ms (0 yields); chunked max span 8 ms (1249 yields). |
| 170 | [170 · Stacking Contexts and the Top Layer](170-stacking-contexts-and-the-top-layer/) | z-index 9999 put the menu on top in 1 of 4 cards; the other 3 trapped it. |
| 188 | [188 · Reading a Response as It Arrives](188-reading-a-response-as-it-arrives/) | decoding each chunk alone returns wrong names with no error at 4 of 55 cuts; a source that waits sends 4 chunks where one that pushes sends 100. |
