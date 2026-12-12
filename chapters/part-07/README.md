# Part 7: React internals

Chapters 29 to 31. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 29 | [29 · React Reconciliation Model](29-react-reconciliation-model/) | same props → 0 child work; prop change → 3 child work. |
| 30 | [30 · React Keys, Lists & Effects](30-react-keys-lists-effects/) | index swaps 2; stable swaps 0; leak listeners 5; clean after unmount 0. |
| 31 | [31 · React Concurrent Model](31-react-concurrent-model/) | commit order: urgent-click → transition-list; fallback visible 100ms. |
