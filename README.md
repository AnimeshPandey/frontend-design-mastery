# frontend-design-mastery

[![CI](https://github.com/AnimeshPandey/frontend-design-mastery/actions/workflows/ci.yml/badge.svg)](https://github.com/AnimeshPandey/frontend-design-mastery/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node 20+](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org/)

**Most frontend resources tell you how the browser works. This one lets you run the trade-offs.**

Interview-shaped **frontend system design** curriculum in TypeScript: deterministic demos with real numbers, property tests, hands-on challenges, and mock interviews. Learn debounce vs throttle, request waterfalls, list virtualization, and (roadmap) caching, abort/races, a11y, security, SSR, and realtime — by watching the metrics move.

> Pedagogical twin of [system-design-mastery](https://github.com/mannietech15/system-design-mastery) for the **client side**. Original FE content; not a fork.

## Why this exists

| Typical FE prep | This repo |
|---|---|
| Blog posts and PDFs | `npx tsx demo.ts` prints falsifiable RESULT lines |
| Framework tutorials that age | Core chapters are framework-free TypeScript |
| "Use a virtual list" advice | 50,000 rows → **23 DOM nodes** in the demo |
| Hand-wavy interview answers | Cite a number you actually ran |

**Keywords:** frontend system design, frontend interview, web performance, TypeScript, virtualization, debounce, request waterfall, accessibility, browser event loop, learn by doing.

## Start in 30 seconds

```bash
git clone https://github.com/AnimeshPandey/frontend-design-mastery.git
cd frontend-design-mastery
npm install
npm run demo -- 01          # debounce vs throttle
npm run demo -- 07          # request waterfalls
npm run demo -- 11          # virtualized list
npm test
```

**Have an hour?** Read [START_HERE.md](START_HERE.md) — three predict-then-run stops.

## Chapters in v0.1

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 01 | [Debounce & Throttle](01-debounce-throttle/) | Same 200 key events → raw **200** calls; debounce 300 ms → **1**; throttle 100 ms → **21** |
| 07 | [Request Waterfalls](07-request-waterfalls/) | Three 200 ms resources: sequential **600** ms; parallel **200** ms; DAG **400** ms |
| 11 | [Virtualized List](11-virtualized-list/) | 50,000 rows: naive **50,000** DOM nodes vs virtualized **23** at mid-list |

Roadmap to v1.0 (41 chapters): event loop, CRP, layout thrashing, HTTP cache, abort/races, normalized cache, optimistic UI, infinite scroll, typeahead, focus/a11y, undo, drag-drop, code splitting, images/CLS, memory, web vitals, XSS, tokens, CSP, routing, SSR/hydration, workers, realtime, React models, offline, i18n, microfrontends, canvas/WebGPU, design tokens — see [STUDY_PLAN.md](STUDY_PLAN.md).

## Ace the interview

| When the interviewer says… | Start with |
|---|---|
| Design autocomplete / typeahead | 01, 07, 11 → roadmap 08, 13 |
| Design an infinite feed | 11 → roadmap 12, 09, 10, 18 |
| Design a data grid | 11 → roadmap 04, 05, 15 |
| Why is this page slow? | 07, 11 → roadmap 03, 04, 05, 20 |

## How to study

1. **Predict** a number before running.
2. Run `npm run demo -- NN`.
3. Change one constant; predict again.
4. Read the chapter README; run unit tests.
5. Build both challenges (`challenges.test.ts` fails until you implement them).
6. Answer the interview questions out loud.

[STUDY_PLAN.md](STUDY_PLAN.md) · [CHEATSHEET.md](CHEATSHEET.md) · [llms.txt](llms.txt) · [AGENTS.md](AGENTS.md)

## Quality bar

- Deterministic demos; CI checks README output matches a real run
- Challenges must **fail** on clean `main` (no spoilers)
- TypeScript strict; Node 20+
- Framework-free core chapters

```bash
npm run ci
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Animesh Pandey
