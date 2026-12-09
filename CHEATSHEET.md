# Cheat sheet (v0.1)

| Chapter | Idea | Trade-off | Remember | Answers |
|---|---|---|---|---|
| 01 Debounce/Throttle | Collapse vs sample events | Debounce waits; throttle updates during burst | 200 keys → 1 debounced / 21 throttled | Typeahead input gating |
| 07 Waterfalls | Sequential vs parallel vs DAG | Parallelism needs caps / BFF | 200 ms ×3 → 600 / 200 / 400 | “Why is TTFB fine but page slow?” |
| 11 Virtual list | Window rows + spacer | a11y / find-in-page harder | 50k rows → ~23 nodes | Infinite feeds, grids |

Night before: re-run the three demos and say the RESULT lines out loud.
