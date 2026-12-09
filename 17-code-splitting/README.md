# 17 · Code Splitting

> Lazy route bytes stay out of the entry download; preload shrinks wait.

## The problem

A single 2 MB entry JS pays for admin settings on the home page. **Route-level splitting** keeps lazy modules out of the initial set. Navigating cold waits for the chunk; **preload** overlaps download with idle time.

## How it works

![Diagram](../assets/17-code-splitting.svg)

- `BundleGraph` tracks module bytes, routes, and lazy edges.
- `initialBytes` sums only non-lazy entry modules.
- `preload(id, atMs)` starts a fake download clock.
- `navigate` wait ≈ remaining bytes / bandwidth.

## The code

- [`createBundleGraph`](code-splitting.ts)

## Run it

```bash
npx tsx 17-code-splitting/demo.ts
npx vitest run 17-code-splitting
```

<!-- demo-output:start -->
```text
SIMULATION: SPA bundles — entry vs lazy settings route
[1/3] Initial download excludes lazy route bytes
set             bytes  modules       
--------------  -----  --------------
initial (home)  60     app,home      
lazy modules    200    settings,admin
[2/3] Navigate to settings: cold vs preloaded
strategy               wait ms  downloaded bytes
---------------------  -------  ----------------
no preload             8        80              
preload 50 ms earlier  0        0               
[3/3] What the numbers mean
  Preload overlaps chunk download with idle time; wait ≈ remaining bytes / bandwidth.

RESULT: initial 60 B (no lazy); cold wait 8 ms; preload wait 0 ms.
        Lazy routes stay out of the entry set; preload shrinks navigation wait.
```
<!-- demo-output:end -->

## Trade-offs

| | Split by route | One bundle |
|---|---|---|
| First load | Smaller | Larger |
| Navigation | May wait on chunk | Instant JS |
| Shared deps | Need careful attribution | Duplicated risk if misconfigured |

## How it's done in production

- Vite/webpack code splitting guides
- web.dev loading performance
- `<link rel=modulepreload>` / framework router preload

## Interview angle

1. Split a mid-size SPA. *Follow-up:* Critical path?
2. Preload vs prefetch.
3. Shared dependency duplication.
4. Import-on-visible.
5. Bundle budgets in CI.
6. Splitting vs SSR/hydration.
7. Microfrontends vs lazy routes.
8. Measure before/after.

## Red flags

- One 2MB SPA entry
- No preload for likely next route
- Duplicating large shared libs
- Ignoring waterfall of nested lazy imports

## Challenges

1. **Shared chunk attribution** — download shared once.
2. **`createVisibleImport`** — import-on-visible.

## Go further

- Chapter 07 waterfalls of JS
- Chapter 25 routing loaders
