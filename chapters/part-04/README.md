# Part 4: Performance, metrics and accessibility

Chapters 17 to 21. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 17 | [17 · Code Splitting](17-code-splitting/) | initial 60 B (no lazy); cold wait 8 ms; preload wait 0 ms. |
| 18 | [18 · Images & CLS](18-images-and-cls/) | unsized CLS 1.0000; reserved CLS 0.0000. |
| 19 | [19 · Memory Leaks](19-memory-leaks/) | no cleanup listeners=100; with cleanup listeners=2. |
| 20 | [20 · Web Vitals](20-web-vitals/) | LCP=hero-img@900ms; INP 40→260 ms; CLS 0.17. |
| 21 | [21 · Accessible Patterns](21-accessible-patterns/) | cycle cancel→confirm→close-x→cancel→close-x; restored=open-modal-btn; announcements=2. |
