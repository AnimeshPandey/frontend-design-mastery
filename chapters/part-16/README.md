# Part 16: Platform architecture

Chapters 64 to 71, and 163. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 64 | [64 · Module Graph & Tree Shaking](64-module-graph-and-tree-shaking/) | barrel import bundles 480.3 KB, sideEffects: false or a direct import 12.0 KB; dual ESM/CJS package runs 2 copies. |
| 65 | [65 · Monorepo & Build Caching](65-monorepo-and-build-caching/) | one change: affected-only builds 8 of 60, API-keyed cache 1; 300 commits average 2.8 builds; critical path 202 s. |
| 66 | [66 · Dependency Graph Health](66-dependency-graph-health/) | a year unchecked: 11 layer violations, 57 of 104 modules in cycles; layer rule + cycle check 0 and 0. |
| 67 | [67 · Migration Strategies](67-migration-strategies/) | big bang goes live at sprint 12 with all 11 regressions at once; strangler at sprint 1, 5% canary worst exposure 0.1%. |
| 68 | [68 · Component API Design](68-component-api-design/) | 10 booleans accept 1024 states, 240 meaningful; 326 of 550 breaking prop changes remove no prop. |
| 69 | [69 · Web Components & Shadow DOM](69-web-components-and-shadow-dom/) | 14 of 26 page rules leak into light DOM, 0 into a shadow root; 500 instances: 500 sheets vs 1 adopted. |
| 70 | [70 · CSS Architecture at Scale](70-css-architecture-at-scale/) | 155 of 200 overrides need !important without layers, 0 with @layer; runtime CSS-in-JS holds 1842 rules after 10 renders. |
| 71 | [71 · Plugin & Extension Architecture](71-plugin-and-extension-architecture/) | shared host object: 20 of 20 plugins reach privileged APIs, facades 10 and 0 ungranted calls; per-plugin timing blames plugin 13. |
| 163 | [163 · Flex Item Sizing](163-flex-item-sizing/) | flex: 1 gives 170, 170 and 260 px where flex: auto gives 100, 180 and 320; min-width: auto overflows a row by 160 px. |
