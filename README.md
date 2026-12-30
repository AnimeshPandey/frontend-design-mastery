# frontend-design-mastery

[![CI](https://github.com/AnimeshPandey/frontend-design-mastery/actions/workflows/ci.yml/badge.svg)](https://github.com/AnimeshPandey/frontend-design-mastery/actions/workflows/ci.yml)
[![Labs](https://github.com/AnimeshPandey/frontend-design-mastery/actions/workflows/labs.yml/badge.svg)](https://github.com/AnimeshPandey/frontend-design-mastery/actions/workflows/labs.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node 20+](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue)](https://www.typescriptlang.org/)

<p align="center">
  <img src="assets/banner.svg" alt="frontend-design-mastery: run the trade-offs" width="800" />
</p>

**Most frontend resources tell you how the browser works. This one lets you run the trade-offs.**

Interview-shaped **frontend system design** curriculum in TypeScript: deterministic demos with real numbers, property tests, hands-on challenges, and mock interviews. Learn debounce vs throttle, request waterfalls, list virtualization, caching, abort/races, a11y, security, SSR, realtime, React models and more, by watching the metrics move.

Read it as a site, with the quiz and flashcards in the browser: [anmshpndy.com/frontend-design-mastery](https://anmshpndy.com/frontend-design-mastery/).

Want to see one pattern break and get fixed, step by step? [The Frontend Casebook](https://frontendcasebook.com/) has interactive case studies with broken and fixed demos, by the same author ([anmshpndy.com](https://anmshpndy.com/)).

> Pedagogical twin of [system-design-mastery](https://github.com/mannietech15/system-design-mastery) for the **client side**. Original FE content; not a fork.

## Why this exists

| Typical FE prep | This repo |
|---|---|
| Blog posts and PDFs | `npx tsx demo.ts` prints falsifiable RESULT lines |
| Framework tutorials that age | Core chapters are framework-free TypeScript |
| "Use a virtual list" advice | 50,000 rows → **24 DOM nodes** in the demo |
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
npm run demo -- 12          # infinite scroll
npm test                    # unit and property tests across 172 chapters + designs
```

**Have an hour?** Read [START_HERE.md](docs/START_HERE.md): four predict-then-run stops, ending on Design 01.

**Where things live:** chapters in [chapters/](chapters/) by part (`chapters/part-PP/NN-slug/`, each part folder lists its chapters), worked designs in [designs/](designs/), mocks in [interviews/](interviews/), study guides in [docs/](docs/), templates in [architecture-kit/](architecture-kit/), shared helpers in [lib/](lib/), tooling in [scripts/](scripts/).

Sample demo captures: [assets/demos/](assets/demos/) · Browser labs on Chromium, Firefox and WebKit (soft CI): `npm run labs`, see [labs/README.md](labs/README.md)

## Chapters (v3.26: 190 in 29 parts)

Parts 1-12 (01-41, 164, 166, 168, 170, 182-184 and 189-190) cover the browser, data, interaction, performance, accessibility, security, architecture and the packs. Part 13 (42-48, Architect Edition) covers client state and data: who owns state, how it propagates, and how it reaches the server and the URL. Part 14 (49-56) covers delivery and reliability: shipping safely, measuring what users get, and alerting on it. Part 15 (57-63) covers collaboration, editors and media: documents that merge, canvases, video, charts, calendars and maps. Part 16 (64-71 and 163) covers platform architecture: module graphs, builds, boundaries, migrations, component APIs, CSS at scale, plugins and how flex items get their width. Part 17 (72-77) covers security, identity and privacy: CORS, OAuth and PKCE, the supply chain, passkeys, consent and cross-origin isolation. Part 18 (78-83) covers advanced rendering and delivery: the animation pipeline, server components and islands, speculation and the back/forward cache, CDNs and the edge, HTTP transport and priorities, and adaptive loading. Part 19 (84-86) covers architecture leadership: decision frameworks and ADRs, tech debt and its return, and team topology and ownership, with a complete [architecture kit](architecture-kit/) of templates, checklists and worked ADRs. Part 20 (87-95) covers agentic AI interfaces: streaming model output, the AG-UI event protocol, tool calls and approvals, generative UI, state shared with an agent, prompt injection and evals, the wider protocol landscape (MCP, MCP Apps, A2A, A2UI), observability and cost, and voice; each chapter teaches the general pattern, then maps it onto AG-UI 1.0's event names and rules. Part 21 (96-104) covers enterprise application architecture: permissions decided by relationships, front ends shared by many tenants, screens defined by metadata, sync engines with a local database, coordination across tabs, formula engines, dashboard query planning, node graph editors and desktop shells for clients that run for weeks. Part 22 (105-113) covers AI product engineering: context engineering and prompt caching, retrieval that respects permissions and checks its citations, reviewing AI edits, apps that agents can use, delegated authority for agents, background agents that survive crashes and deploys, the model gateway, models in the browser, and releasing prompt and model changes. Part 23 (114-119) covers agents in the enterprise: agent payments and mandates, recognizing agent traffic, agent memory, running generated code safely, AI disclosure and content provenance, and codebases that agents can change. Part 24 (120-127) covers regulated enterprise frontends: SSO, SCIM and deprovisioning, audit logs and support access, bulk imports and operations, payment pages and script integrity, embeddable widgets, end-to-end encryption, accessibility compliance at scale, and data residency. Part 25 (128-135) covers frontend cybersecurity at depth: XS-Leaks and side channels, DOM XSS through gadgets and sanitizers, clickjacking and UI redressing, session theft and device-bound sessions, hosting untrusted content, account takeover and abuse, package publishing and build provenance, and browser incident response. Part 26 (136-143) covers security architecture and trust: threat modeling a frontend, browser extensions, agentic browsers on your site, FedCM and federated sign-in, post-quantum cryptography, security headers as code, fraud signals without fingerprinting, and authorization in sync engines. Part 27 (144-151) covers TypeScript as it is asked about in interviews and reviews: inference and generics, narrowing and discriminated unions, variance and assignability, types at the runtime boundary, conditional and mapped types, type-check speed, upgrading to TypeScript 6 and 7, and types for published packages. Part 28 (152-157) covers JavaScript you are asked to build: promise combinators, concurrency limits and retries, event emitters, caches and memoisation, deep clone and deep equality. Part 29 (from 158) covers AI agents on the server, starting with the agent loop and the guards that keep it from running forever. Every chapter carries a `Level` line (L3-L6), the chapters it builds on, and a **Model limits** line saying what its model leaves out.

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 01 | [01 · Debounce & Throttle](chapters/part-01/01-debounce-throttle/) | raw 200 calls; debounce 300 ms → 1; throttle 100 ms → 21. |
| 02 | [02 · Event Loop](chapters/part-01/02-event-loop/) | classic order: sync → promise-then → timeout-0. |
| 03 | [03 · Critical Rendering Path](chapters/part-01/03-critical-rendering-path/) | blocking CSS → FCP 210 ms; without CSS → FCP 100 ms. |
| 04 | [04 · Layout Thrashing](chapters/part-01/04-layout-thrashing/) | interleaved 500 layouts; batched 1 layout. |
| 05 | [05 · Long Tasks & Yield](chapters/part-01/05-long-tasks-and-yield/) | processAll max span 10000 ms (0 yields); chunked max span 8 ms (1249 yields). |
| 06 | [06 · HTTP Cache Headers](chapters/part-02/06-http-cache-headers/) | t=30s → HIT (network 0); t=90s → REVALIDATE (validate with ETag). |
| 07 | [07 · Request Waterfalls](chapters/part-02/07-request-waterfalls/) | sequential 600 ms; parallel 200 ms; DAG 400 ms. |
| 08 | [08 · Abort, Races & Stale](chapters/part-02/08-abort-races-and-stale/) | view="ab"; aborted 1; inFlight after abort=0. |
| 09 | [09 · Normalized Cache](chapters/part-02/09-normalized-cache/) | 1 updateEntity → feed/leaderboard/dms all show "Ada Lovelace". |
| 10 | [10 · Optimistic UI](chapters/part-02/10-optimistic-ui/) | optimistic paint 0 ms / confirm 200 ms; pessimistic paint 200 ms. |
| 11 | [11 · Virtualized List](chapters/part-03/11-virtualized-list/) | naive 50000 nodes; virtualized 24 nodes at mid-list (overscan 3). |
| 12 | [12 · Infinite Scroll](chapters/part-03/12-infinite-scroll/) | fetches 3; pages [p0,p1,p2]; items 6; done=true. |
| 13 | [13 · Typeahead](chapters/part-03/13-typeahead/) | keystrokes 6; requests 1; cacheHits 1; painted 2. |
| 14 | [14 · Selection & Focus](chapters/part-03/14-selection-and-focus/) | activeIndex=0; tabIndex=0 count=1; aria-activedescendant=option-0. |
| 15 | [15 · Undo / Redo](chapters/part-03/15-undo-redo/) | coalesced "hello" → undoDepth 1; 100 edits undo/redo match (len 100). |
| 16 | [16 · Drag & Drop Reorder](chapters/part-03/16-drag-drop-reorder/) | drag 3→7: abcdefgh → abcefghd; cancel noop; keyboard still a permutation. |
| 164 | [164 · Measured Rows and Scroll Anchoring](chapters/part-03/164-scroll-anchoring/) | keeping the pixel moves the text 39 times in 40 scroll steps; keeping the row moves it 0 px. |
| 166 | [166 · Resumable Uploads](chapters/part-02/166-resumable-uploads/) | the drops cost one request 2.00 times the file and parts 1.10 times. |
| 168 | [168 · Database Upgrades With Tabs Open](chapters/part-02/168-database-upgrades-with-tabs-open/) | the old tab left the new one with "blocked" and the third with "nothing". |
| 170 | [170 · Stacking Contexts and the Top Layer](chapters/part-01/170-stacking-contexts-and-the-top-layer/) | z-index 9999 put the menu on top in 1 of 4 cards; the other 3 trapped it. |
| 188 | [188 · Reading a Response as It Arrives](chapters/part-01/188-reading-a-response-as-it-arrives/) | decoding each chunk alone returns wrong names with no error at 4 of 55 cuts; a source that waits sends 4 chunks where one that pushes sends 100. |
| 17 | [17 · Code Splitting](chapters/part-04/17-code-splitting/) | initial 60 B (no lazy); cold wait 8 ms; preload wait 0 ms. |
| 18 | [18 · Images & CLS](chapters/part-04/18-images-and-cls/) | unsized CLS 1.0000; reserved CLS 0.0000. |
| 19 | [19 · Memory Leaks](chapters/part-04/19-memory-leaks/) | no cleanup listeners=100; with cleanup listeners=2. |
| 20 | [20 · Web Vitals](chapters/part-04/20-web-vitals/) | LCP=hero-img@900ms; INP 40→260 ms; CLS 0.17. |
| 21 | [21 · Accessible Patterns](chapters/part-04/21-accessible-patterns/) | cycle cancel→confirm→close-x→cancel→close-x; restored=open-modal-btn; announcements=2. |
| 22 | [22 · XSS & Safe HTML](chapters/part-05/22-xss-safe-html/) | innerHTML execs=1; textContent execs=0. |
| 23 | [23 · Tokens & Storage](chapters/part-05/23-tokens-and-storage/) | localStorage stolen=true; httpOnly stolen=false; document.cookie blocked=true. |
| 24 | [24 · CSP & Trusted Types](chapters/part-05/24-csp-and-trusted-types/) | inline blocked=true; string sink rejected=true; TrustedHTML assigns=1. |
| 25 | [25 · Client Routing](chapters/part-06/25-client-routing/) | params 50/50; scroll restores 50; blocked 1. |
| 26 | [26 · SSR & Hydration](chapters/part-06/26-ssr-hydration/) | Date.now → 1 mismatch(es); stable → 0; random×10 → 10. |
| 27 | [27 · Web Workers](chapters/part-06/27-web-workers/) | main blocked 220ms; worker main blocked 2ms. |
| 28 | [28 · Realtime Transport](chapters/part-06/28-realtime-transport/) | naive opens 21; backoff opens 4; SSE replay 2. |
| 29 | [29 · React Reconciliation Model](chapters/part-07/29-react-reconciliation-model/) | same props → 0 child work; prop change → 3 child work. |
| 30 | [30 · React Keys, Lists & Effects](chapters/part-07/30-react-keys-lists-effects/) | index swaps 2; stable swaps 0; leak listeners 5; clean after unmount 0. |
| 31 | [31 · React Concurrent Model](chapters/part-07/31-react-concurrent-model/) | commit order: urgent-click → transition-list; fallback visible 100ms. |
| 32 | [32 · Service Worker Cache](chapters/part-08/32-service-worker-cache/) | cache-first hit ratio 0.71 (5h/2m); skipWaiting clients 4. |
| 33 | [33 · Offline Sync & Conflicts](chapters/part-08/33-offline-sync-conflicts/) | applied 9; conflicts 1; dup skipped on enqueue/replay. |
| 34 | [34 · ICU Messages](chapters/part-09/34-icu-messages/) | PL few(3)="3 elementy"; escaped=2 in safe hello. |
| 35 | [35 · RTL Reflow & Layout](chapters/part-09/35-rtl-reflow-layout/) | physical bugs 2; logical ok 3. |
| 36 | [36 · iframe Isolation](chapters/part-10/36-iframe-isolation/) | scripts blocked=true; spoofAccepted no-check=5 check=0. |
| 37 | [37 · Module Federation Tradeoffs](chapters/part-10/37-module-federation-tradeoffs/) | shared 290000B vs isolated 390000B; remote fail hostUp=true. |
| 38 | [38 · Canvas Virtual Grid](chapters/part-11/38-canvas-virtual-grid/) | DOM 100000 vs canvas draws 324; hit 101:5. |
| 39 | [39 · WebGPU Hello Compute](chapters/part-11/39-webgpu-hello-compute/) | CPU 200ms vs GPU 10ms; fallback=fallback-cpu. |
| 40 | [40 · Design Tokens Perf](chapters/part-12/40-design-tokens-perf/) | css-vars layouts 1; inline layouts 500 (500 components). |
| 41 | [41 · Theming Runtime Cost](chapters/part-12/41-theming-runtime-cost/) | FOUC frames without blocker 2; with blocker 0; contrast fails 2. |
| 42 | [42 · State Taxonomy & Ownership](chapters/part-13/42-state-taxonomy-and-ownership/) | copied state 4 desyncs over 40 actions, stale after 39; one owner + selectors 0. |
| 43 | [43 · Reactivity Models](chapters/part-13/43-reactivity-models/) | one leaf: top-down 1000 renders, dirty checking 2000 evals, signals 1 effect run. |
| 44 | [44 · State Machines & Statecharts](chapters/part-13/44-state-machines-and-statecharts/) | boolean flags 4 impossible combinations over 10,000 events; machine 0. |
| 45 | [45 · Forms & Validation](chapters/part-13/45-forms-and-validation/) | 200 renders per keystroke vs 1; stale async results 5280 of 10000 vs 0. |
| 46 | [46 · Query Cache & Invalidation](chapters/part-13/46-query-cache-and-invalidation/) | no invalidation 8 of 12 screens stale; tags 0 stale, 58 refetches; everything 240. |
| 47 | [47 · API Styles & BFF](chapters/part-13/47-api-styles-and-bff/) | REST 7 requests, 3 round trips; GraphQL and BFF 1; N+1 51 calls vs 2 batched. |
| 48 | [48 · URL State & Deep Linking](chapters/part-13/48-url-state-and-deep-linking/) | shared links reproduced 0 vs 100 of 100; history entries 40 vs 1. |
| 49 | [49 · Deployment Skew & Versioning](chapters/part-14/49-deployment-skew-and-versioning/) | deleting old assets fails 44.2% of post-deploy navigations; keep 1 h + poll 0. |
| 50 | [50 · Feature Flags & Rollouts](chapters/part-14/50-feature-flags-and-rollouts/) | stable hash 0 variant flips vs 616,122 random; gated ramp exposes 992 users vs 100,000. |
| 51 | [51 · Experimentation & Metrics](chapters/part-14/51-experimentation-and-metrics/) | A/A false positives 4.9% with one look, 19.5% peeking 10 times; 52/48 split z = 4.00. |
| 52 | [52 · Frontend Observability](chapters/part-14/52-frontend-observability/) | 999 error groups by message vs 3 by fingerprint; plain fetch on pagehide loses 88.0%, beacon 0. |
| 53 | [53 · Client Resilience Patterns](chapters/part-14/53-client-resilience-patterns/) | 3 retries send 3.43× calls in an incident, budget + breaker 0.09×; page boundary blanks 21.9% of loads. |
| 54 | [54 · Testing Architecture](chapters/part-14/54-testing-architecture/) | flaky suite red on 63.9% of clean runs, retry once 2.0%; round-robin shards 51.4% over balance. |
| 55 | [55 · Performance Regression & Budgets](chapters/part-14/55-performance-regression-and-budgets/) | single run 25.0% false alarms; median of 15 + MAD catches 82.4% at 4.1%. |
| 56 | [56 · SLOs & Error Budgets](chapters/part-14/56-slos-and-error-budgets/) | 5-minute threshold raises 87 alerts in a healthy month, burn-rate alerts 0; fast burn pages in 41 min. |
| 57 | [57 · CRDT & OT Basics](chapters/part-15/57-crdt-and-ot-basics/) | index edits agree in 0 of 1000 delivery orders; sequence CRDT agrees and keeps every edit in 1000. |
| 58 | [58 · Rich Text Document Model](chapters/part-15/58-rich-text-document-model/) | unnormalized model breaks invariants in 1000 of 1000 states; mapped selection 1000 of 1000, raw offsets 15. |
| 59 | [59 · Scene Graph & Canvas Editor](chapters/part-15/59-scene-graph-and-canvas-editor/) | 100,000 shapes: linear hit test checks 73354, grid 9.14; a move repaints 10.22 shapes. |
| 60 | [60 · Adaptive Bitrate & Media Pipeline](chapters/part-15/60-adaptive-bitrate-and-media-pipeline/) | 60 s buffer: throughput rule 18 stalls, buffer-based 0; 12 s buffer: 93 vs 188. |
| 61 | [61 · Time-Series Downsampling & Charts](chapters/part-15/61-timeseries-downsampling-and-charts/) | 1,000,000 points to 2,000: LTTB keeps 20 of 20 spikes, stride 1. |
| 62 | [62 · Calendar Layout & Time](chapters/part-15/62-calendar-layout-and-time/) | 200 events in 33 columns, not 200; daily 09:00 stored in UTC drifts on 238 of 365 days, zoned 0. |
| 63 | [63 · Map Tiles & Spatial Rendering](chapters/part-15/63-map-tiles-and-spatial-rendering/) | 1-tile prefetch ring cuts blank tile-frames from 3785 to 567 for 232 more requests. |
| 64 | [64 · Module Graph & Tree Shaking](chapters/part-16/64-module-graph-and-tree-shaking/) | barrel import bundles 480.3 KB, sideEffects: false or a direct import 12.0 KB; dual ESM/CJS package runs 2 copies. |
| 65 | [65 · Monorepo & Build Caching](chapters/part-16/65-monorepo-and-build-caching/) | one change: affected-only builds 8 of 60, API-keyed cache 1; 300 commits average 2.8 builds; critical path 202 s. |
| 66 | [66 · Dependency Graph Health](chapters/part-16/66-dependency-graph-health/) | a year unchecked: 11 layer violations, 57 of 104 modules in cycles; layer rule + cycle check 0 and 0. |
| 67 | [67 · Migration Strategies](chapters/part-16/67-migration-strategies/) | big bang goes live at sprint 12 with all 11 regressions at once; strangler at sprint 1, 5% canary worst exposure 0.1%. |
| 68 | [68 · Component API Design](chapters/part-16/68-component-api-design/) | 10 booleans accept 1024 states, 240 meaningful; 326 of 550 breaking prop changes remove no prop. |
| 69 | [69 · Web Components & Shadow DOM](chapters/part-16/69-web-components-and-shadow-dom/) | 14 of 26 page rules leak into light DOM, 0 into a shadow root; 500 instances: 500 sheets vs 1 adopted. |
| 70 | [70 · CSS Architecture at Scale](chapters/part-16/70-css-architecture-at-scale/) | 155 of 200 overrides need !important without layers, 0 with @layer; runtime CSS-in-JS holds 1842 rules after 10 renders. |
| 71 | [71 · Plugin & Extension Architecture](chapters/part-16/71-plugin-and-extension-architecture/) | shared host object: 20 of 20 plugins reach privileged APIs, facades 10 and 0 ungranted calls; per-plugin timing blames plugin 13. |
| 72 | [72 · CORS & Preflight](chapters/part-17/72-cors-and-preflight/) | 1000 calls cost 1839 requests with no max-age, 1000 same-origin; reflecting Origin admits 6 of 6 attacker origins. |
| 73 | [73 · OAuth, OIDC & PKCE for SPAs](chapters/part-17/73-oauth-oidc-pkce-for-spas/) | 97 of 97 intercepted codes redeemed without PKCE, 0 with it; XSS keeps tokens 720.0 h from localStorage, 0.0 h behind a BFF. |
| 74 | [74 · Supply Chain & Third-Party Scripts](chapters/part-17/74-supply-chain-and-third-party-scripts/) | a malicious version lands in 178 of 200 apps without a lockfile, 0 with a release-age delay; a compromised CDN file runs in 6 of 6 scripts without SRI and 2 with it. |
| 75 | [75 · WebAuthn & Passkeys](chapters/part-17/75-webauthn-and-passkeys/) | a look-alike page takes 727 accounts with passwords, 661 with one-time codes, 0 with passkeys; 0 of 200 replays accepted. |
| 76 | [76 · Privacy & Consent Architecture](chapters/part-17/76-privacy-and-consent-architecture/) | 7 of 7 optional scripts run before the choice when loaded eagerly, 0 with a default-deny loader; placeholders stop frame tracking. |
| 77 | [77 · Cross-Origin Isolation](chapters/part-17/77-cross-origin-isolation/) | COOP + COEP require-corp blocks 4 of 9 embeds and breaks 2 of 2 popup flows, 0 and 0 after fixes; filter 800 ms → 115 ms. |
| 78 | [78 · Animation Pipeline](chapters/part-18/78-animation-pipeline/) | animating left/top drops 50 of 120 frames, a compositor transform 0; explicit Euler springs reach 6.51e+3 with 250 ms frames, substeps stay at 1.000. |
| 79 | [79 · Server Components & Islands](chapters/part-18/79-rsc-and-islands/) | full hydration ships 327 KB and hydrates 1220 nodes, islands 106 KB and 160; 3 of 8 props cannot cross a client boundary. |
| 80 | [80 · Prefetch, Prerender & bfcache](chapters/part-18/80-prefetch-prerender-and-bfcache/) | prefetching every link: 147 ms but 850 KB wasted a navigation, hover 273 ms for 120 KB; an unload listener (still a blocker in desktop Firefox) turns 10 ms back navigations into 453 ms. |
| 81 | [81 · CDN & Edge Architecture](chapters/part-18/81-cdn-and-edge-architecture/) | a normalised key lifts the edge hit rate from 33.8% to 60.4%, a shield cuts origin requests to 24542; Vary: Cookie hits 0.3%. |
| 82 | [82 · HTTP Transport & Prioritization](chapters/part-18/82-http-transport-and-prioritization/) | HTTP/2 without priorities paints the hero at 3569 ms against 1832 ms on HTTP/1.1, 880 ms with fetchpriority; loss holds back 19 of 31 resources on TCP, 0 on QUIC. |
| 83 | [83 · Adaptive Loading & Device Tiers](chapters/part-18/83-adaptive-loading-and-device-tiers/) | the full page loads in 14.7 s at p75 and kills 1009 tabs; lite first with a measured upgrade loads in 2.6 s, kills 0 and gives 40% the full page. |
| 84 | [84 · Decision Frameworks & ADRs](chapters/part-19/84-decision-frameworks-and-adrs/) | islands win the weighted matrix with 3.80, but +0.036 on one weight hands it to the SPA; reviewing by door type costs 102 reviewer hours against 192 for heavy review of everything. |
| 85 | [85 · Tech Debt & ROI](chapters/part-19/85-tech-debt-and-roi/) | ranking by value per point fills the quarter with 129 where 149 was possible; a build cache pays back $40,000 in week 5, week 9 at a 20% wait share, never at a one-minute saving. |
| 86 | [86 · Team Topology & Ownership](chapters/part-19/86-team-topology-and-ownership/) | layer teams put 78% of pull requests across two or more teams; co-change clusters cut it to 25%, and versioned platform releases to 9%. |
| 87 | [87 · Streaming LLM Output](chapters/part-20/87-streaming-llm-output/) | splitting reads on blank lines loses 180 of 817 events; a render per token keeps a low-end main thread busy for 7,593 ms of a 9.4 s stream, one render per frame and parsing the open block 1,435 ms. |
| 88 | [88 · The AG-UI Event Protocol](chapters/part-20/88-ag-ui-event-protocol/) | a hand-rolled reducer misplaces 41 characters and hangs after RUN_ERROR; the AG-UI reducer handles all 105 events, and snapshots replay with 0 duplicated characters against 469. |
| 89 | [89 · Tool Calls and Human in the Loop](chapters/part-20/89-tool-calls-and-human-in-the-loop/) | acting before TOOL_CALL_END runs 331 of 376 calls with truncated arguments; asking only for irreversible calls shows 91 prompts instead of 376. |
| 90 | [90 · Generative UI](chapters/part-20/90-generative-ui/) | innerHTML runs attacker code in 16 of 400 replies; a component catalog with a props schema runs none, and per-node fallback shows all 400. |
| 91 | [91 · Shared Agent State](chapters/part-20/91-shared-agent-state/) | positional patches put 441 writes on the wrong task while the user edits; keyed state cuts rejections to 86, and a non-atomic applier moves $540 of budget. |
| 92 | [92 · Agent UI Security and Evals](chapters/part-20/92-agent-ui-security-and-evals/) | rendering model markdown as-is leaks 20 times with no click; checking only the recipient stops every leaking email and blocks 0 legitimate ones. |
| 93 | [93 · Agent Protocol Landscape](chapters/part-20/93-agent-protocol-landscape/) | assuming the newest version fails silently for 576 of 1,000 pairs; checking only the origin lets 261 bad iframe messages through, source and contract checks 0. |
| 94 | [94 · Agent Observability and Cost](chapters/part-20/94-agent-observability-and-cost/) | adding provider token counts as reported overstates cost by 15.7%; reserving each call's worst case leaves 0 users over budget against 83. |
| 95 | [95 · Voice and Realtime Agents](chapters/part-20/95-voice-and-realtime-agents/) | playing on arrival glitches 64.8 times a minute, an adaptive buffer 4.7 at 132 ms; ducking then stopping handles all 316 interruptions with 0 false stops. |
| 96 | [96 · Authorization in the UI](chapters/part-21/96-authorization-in-the-ui/) | bundled roles guess 80.2 of 200 buttons wrong per screen; one batched check takes 86 ms against 2789 ms, and a consistency token leaks 0 of 400 revocations against 37 on any replica. |
| 97 | [97 · Multi-Tenant SaaS Front Ends](chapters/part-21/97-multi-tenant-saas-frontends/) | a tenant cookie with cache keys that leave the tenant out shows another tenant's rows in 9231 of 28062 renders; the tenant in the URL and every key shows none, and a theme inlined at the edge removes 1467 ms of the default brand. |
| 98 | [98 · Metadata-Driven Applications](chapters/part-21/98-metadata-driven-applications/) | failing on an unknown field type breaks 389 of 2000 screens and skipping it wipes 1367 values; negotiating capabilities breaks none, and a dependency graph evaluates 4.7 rules a keystroke instead of 1207. |
| 99 | [99 · Sync Engines and Client Databases](chapters/part-21/99-sync-engines-and-client-databases/) | downloading the whole workspace first shows the first screen after 8.1 s, the first view first 0.17 s; rebasing pending edits makes none vanish, against 311 renders when rows are replaced. |
| 100 | [100 · Many Tabs, One User](chapters/part-21/100-cross-tab-coordination/) | 8 uncoordinated tabs open 8 streams and sign the person out 1291 times in 30 days; a leader tab uses 1 and refreshing under a lock never signs out; stealing a frozen leader's lock recovers in 6.3 s instead of 27.9 min. |
| 101 | [101 · Formula Engines and Incremental Recalculation](chapters/part-21/101-formula-engines-and-incremental-recalculation/) | recalculating all 80000 formulas costs 400 ms per edit; dirty cells in topological order evaluate 1690 on average, and in the order found leave 1179.6 cells wrong; a calculation worker keeps input free. |
| 102 | [102 · Dashboard Query Orchestration](chapters/part-21/102-dashboard-query-orchestration/) | merging queries cuts 24 requests to 17 and visible widgets first brings them to 1.52 s from 2.91 s; a million rows decode in 22 ms as Arrow against 350 ms as JSON. |
| 103 | [103 · Node Graph Editors and Workflow Builders](chapters/part-21/103-node-graph-editors-and-workflow-builders/) | re-rendering every node costs 118.2 ms a drag frame, memoized nodes 4.63 ms and visible-only 0.21 ms; checks when connecting catch 1493 of 1567 mistakes; auto-layout after each change moves other nodes in 62.0 of 80 edits. |
| 104 | [104 · Desktop Shells and Long-Lived Clients](chapters/part-21/104-desktop-shells-and-long-lived-clients/) | exposing ipcRenderer lets an injected script reach 200 of 200 goals, validated narrow handlers 0; installing on restart leaves clients 12 releases behind, and blocking versions over 2 behind cuts the support window to 3. |
| 105 | [105 · Context Engineering and Prompt Caching](chapters/part-22/105-context-engineering-and-prompt-caching/) | the time at the top of the system prompt reads nothing from the cache and costs $1038 per 1,000 conversations; a stable prefix reads 75.4% at $318, and summaries answer 86.4% at $118 per 1,000 questions instead of $548. |
| 106 | [106 · Permission-Aware Retrieval and Citations](chapters/part-22/106-permission-aware-retrieval-and-citations/) | with no check 100.0% of answers cite a document the asker cannot open; filtering inside the index keeps 100.0% of the relevant ones against 20.0%, and a change feed cites a revoked document in 1 of 10,000 answers against 85. |
| 107 | [107 · Reviewing AI Edits](chapters/part-22/107-reviewing-ai-edits/) | replacing the whole file loses all 2635 edits made while the model wrote; a three-way merge from the version the model read loses none, and hunk-by-hunk review keeps 12.7 unwanted hunks per 1,000 instead of 115.2. |
| 108 | [108 · Apps That Agents Can Use](chapters/part-22/108-apps-that-agents-can-use/) | accessibility-tree agents finish 70.1% of tasks when 15% of controls have no name and 99.6% when all do; declared tools finish 100.0% in 6.3 s against 66.9 s, and signing method and path lets in 0 replays. |
| 109 | [109 · Delegated Authority for Agents](chapters/part-22/109-delegated-authority-for-agents/) | the user's own token runs 380 of 788 injected actions; an exchanged task token runs 81, and binding it to the agent's key makes a leaked token worth 0 API-minutes instead of 1,920. |
| 110 | [110 · Background Agents and Durable Runs](chapters/part-22/110-background-agents-and-durable-runs/) | keeping runs in memory leaves 150 per 1,000 half done; retrying from the start redoes 835 side effects per 1,000 runs and idempotency keys 0; parking runs loses none of 290 waits against 162. |
| 111 | [111 · The Model Gateway](chapters/part-22/111-the-model-gateway/) | without per-tenant limits 286 of 4679 requests from other tenants are refused, with token buckets 0; falling back fails 4 requests against 529, and flushing each event shows the first token after 0.94 s against 5.47 s. |
| 112 | [112 · Models in the Browser](chapters/part-22/112-models-in-the-browser/) | the built-in model alone reaches 29.9% of people; adding a cloud path where it is missing reaches 100.0% at 1.5 s and cuts cloud cost from $27.01 to $22.20, while downloading on page load wastes 780.1 GB per 1,000 sessions. |
| 113 | [113 · Releasing Prompt and Model Changes](chapters/part-22/113-releasing-prompt-and-model-changes/) | looking at 10 examples ships 163 of 280 harmful changes and 400 ship 22; a generic judge agrees 84.8% with a kappa of 0.37; a canary watching each slice hits 1,710 sessions against 221,640. |
| 114 | [114 · Agent Payments and Mandates](chapters/part-23/114-agent-payments-and-mandates/) | a stored card charges 1751 wrong purchases per 10,000 and an open mandate 746; approval only on exceptions lets 182 through at 0.35 prompts; only a single-use mandate checked by the processor takes duplicate charges from 516 to 0. |
| 115 | [115 · Recognizing Agent Traffic](chapters/part-23/115-recognizing-agent-traffic/) | trusting the User-Agent string treats 8,434 bot requests as agents; signatures let none through, and re-fetching the key directory on an unknown keyid misses 0 agent requests after rotations instead of 242. |
| 116 | [116 · Agent Memory](chapters/part-23/116-agent-memory/) | one memory per user recalls 211.3 facts from another project per 1,000 conversations, a project memory plus a preferences profile 10.9; letting the model save anything stores 221 planted memories that steer 2,652 later conversations. |
| 117 | [117 · Running Generated Code Safely](chapters/part-23/117-running-generated-code-safely/) | a frame with allow-scripts and allow-same-origin stops none of 229 malicious apps; a separate site with CSP leaves 30, all by self-navigation; a worker with a 2 s limit stops all 353 runaway apps with no freeze. |
| 118 | [118 · AI Disclosure and Content Provenance](chapters/part-23/118-ai-disclosure-and-content-provenance/) | a label in the product reaches 39% of where generated images go, a manifest the CDN drops 0%, a kept manifest 57% and a manifest plus watermark 96%; showing missing credentials as unknown stops 898 AI images being called not AI. |
| 119 | [119 · Codebases Agents Can Change](chapters/part-23/119-codebases-agents-can-change/) | with nothing to run, 300 type errors per 1,000 agent PRs reach review, with 40 second changed-file checks 0; treating every red test as real sends 447 tasks per 1,000 after a flaky failure, and copying nearby code sends 547 convention breaks to review. |
| 120 | [120 · SSO, SCIM and Deprovisioning](chapters/part-24/120-sso-scim-and-deprovisioning/) | with SSO alone a leaver keeps access a median 609 minutes; SCIM deactivation still leaves 948 per 1,000 active after an hour; revoking sessions and pushing a session-revoked event takes that and open tabs showing data to 0. |
| 121 | [121 · Audit Logs and Support Access](chapters/part-24/121-audit-logs-and-support-access/) | browser-sent audit events miss 758 reads and accept 44 forged ones; a shared admin login puts 22,763 actions under the wrong name; an hourly signed digest leaves 1 tampering insider in 1,000 undetected. |
| 122 | [122 · Bulk Imports and Operations](chapters/part-24/122-bulk-imports-and-operations/) | row-by-row imports create 2,492 duplicate rows, keyed batches none; select all that sends the page misses 11,909 of 12,000 rows; undo from a change log that skips edited rows loses 0 edits instead of 7,755. |
| 123 | [123 · Payment Pages and Script Integrity](chapters/part-24/123-payment-pages-and-script-integrity/) | skimming code runs 1,954 days per 1,000 pages with nothing checked, 860 with CSP and 0 with hosted card fields; data-centre scans never notice 598 of 1,000 incidents, browser reports 95. |
| 124 | [124 · Embeddable Widgets](chapters/part-24/124-embeddable-widgets/) | injected markup looks wrong on 532 of 1,000 hosts and breaks 153; a normal cookie leaves 37.8% of visits signed out; latest-only releases break each host 366.3 days, a host-named API version none. |
| 125 | [125 · End-to-End Encryption in Web Apps](chapters/part-24/125-end-to-end-encryption-in-web-apps/) | no key backup loses 1,241 of 10,000 people's data, a passkey-wrapped backup 147 with no breach exposure; a ratchet tree needs 13 encryptions per removal instead of 4,999. |
| 126 | [126 · Accessibility Compliance at Scale](chapters/part-24/126-accessibility-compliance-at-scale/) | a yearly audit leaves issues live 228.2 days, CI rules plus shared components plus manual passes 2.8; a conformance report regenerated with a manual checklist carries 14 days of false claims a year instead of 3,175. |
| 127 | [127 · Data Residency in the Frontend](chapters/part-24/127-data-residency-in-the-frontend/) | default tool regions send 2,450.8 personal events per 1,000 views out of the EU, an EU collector with tokens 8.5; nearest-edge TLS decrypts 12,056 responses a day abroad, regional processing none. |
| 128 | [128 · XS-Leaks and Side Channels](chapters/part-25/128-xs-leaks-and-side-channels/) | with no checks attacker pages learn 899.7 answers per 1,000 probes, with frame-ancestors and COOP 64.9; a 404-for-no-results search loses 1,956 of 2,000 codes; enforcing Fetch Metadata by route inventory breaks 2 endpoint-days instead of 184. |
| 129 | [129 · DOM XSS, Gadgets and Sanitizers](chapters/part-25/129-dom-xss-gadgets-and-sanitizers/) | a regex allowlist lets 5,869 of 10,000 malicious comments run, DOMPurify with prefixed ids and no data- attributes 30; Trusted Types with named policies leave 0 exploitable sinks; freezing Object.prototype stops all pollution gadgets. |
| 130 | [130 · Clickjacking and UI Redressing](chapters/part-25/130-clickjacking-and-ui-redressing/) | frame-ancestors leaves 1,522 of 10,000 consent attacks, all double-click swaps, and a gesture check 0; disabling buttons until the mouse moves locks out 363 assistive technology users a day, asking for a second click none. |
| 131 | [131 · Session Theft and Device-Bound Sessions](chapters/part-25/131-session-theft-and-device-bound-sessions/) | tokens in storage give an XSS attacker 720.0 hours per victim, a BFF 0.5; infostealers keep 445.1 until sessions are short (5.9) or device-bound (180.0 at 60% support); rotating refresh tokens kept only in memory leave 2,791 working over a day. |
| 132 | [132 · Hosting Untrusted Content](chapters/part-25/132-hosting-untrusted-content/) | uploads served from the app origin run 10,000 of 10,000 as the app; a subdomain allows 4,890 same-site forgeries, a shared sandbox origin 3,243 file reads, one origin per file none; re-encoding strips 24,495 photo locations. |
| 133 | [133 · Account Takeover and Abuse Defense](chapters/part-25/133-account-takeover-and-abuse-defense/) | lockout and IP limits leave all 10,034 stuffing takeovers; breach-list checks leave 1,981 and a new-device step-up 71; uneven hashing still identifies 19,218 customers by timing; a puzzle for everyone blocks 1,814 people. |
| 134 | [134 · Package Publishing and Build Provenance](chapters/part-25/134-package-publishing-and-build-provenance/) | long-lived tokens let a worm reach 4,595 maintainers in a week, trusted publishing 23, a reviewed release environment none beyond the seeds; blocking install scripts takes malicious CI runs from 496 to 0. |
| 135 | [135 · Browser Incident Response](chapters/part-25/135-browser-incident-response/) | waiting leaves 43,220 clients on a bad build a day later, a skip-waiting service worker 1,154; revoking by build id and token window stops every stolen session with 150,000 signed out instead of 400,000; CSP reports find 30 of 40 incidents within an hour. |
| 136 | [136 · Threat Modeling a Frontend](chapters/part-26/136-threat-modeling-a-frontend/) | fixing in the pen test's order costs $488k of expected loss, by loss per engineer-day $263k; a Top 10 checklist finds 19 of 40 threats and abuse cases 29; a yearly review leaves new threats open 1,580 threat-days, boundary-triggered sessions 679. |
| 137 | [137 · Browser Extensions](chapters/part-26/137-browser-extensions/) | 1,023 of 100,000 users run a malicious extension; HttpOnly cookies still allow 774 takeovers and a passkey step-up 0; access to every site exposes 301 sites per user, own domains 2; hostile page triggers fall from 1,966 to 465 with externally_connectable and 0 with a popup confirm. |
| 138 | [138 · Agentic Browsers on Your Site](chapters/part-26/138-agentic-browsers-on-your-site/) | planted instructions in user content hijack agents 5,813 times, 66 after stripping hidden text, reader reports and a scanner; an in-page dialog leaves all 2,208 harmful actions, risk-based step-up 224 for 1.2 prompts a month; blocking automation loses 17,500 tasks. |
| 139 | [139 · FedCM and Federated Sign-In](chapters/part-26/139-fedcm-and-federated-sign-in/) | an iframe button needing third-party cookies breaks 2,376 sign-ins and shows the provider 34,543 page views; FedCM with a redirect fallback none; a decoded token allows 8,521 takeovers and a session-bound nonce 0; linking on matching email 100. |
| 140 | [140 · Post-Quantum Cryptography for Web Apps](chapters/part-26/140-post-quantum-cryptography-for-web-apps/) | waiting for defaults leaves 123,460 messages open to harvest now, decrypt later; post-quantum TLS to the origin 3,878 and app-layer encryption 0; hybrid key agreement adds 2.3 kB and 6.4 ms; an ML-DSA-44 token is 3,671 bytes against 43 for an opaque ID. |
| 141 | [141 · Security Headers as Code](chapters/part-26/141-security-headers-as-code/) | hand-written headers leave 37,417 route-days with a gap, one compiled policy 773 and a daily scan 4; only the scan catches cached nonces and stripped headers (15 days live, not 2,677); enforcing CSP at once breaks 320 page views, page by page 1. |
| 142 | [142 · Fraud Signals without Fingerprinting](chapters/part-26/142-fraud-signals-without-fingerprinting/) | a device fingerprint lets $164,121 of fraud through and blocks 3,015 honest customers; consent-gated, $189,175; first-party signals, tokens and step-up block 264; per-IP limits answer all 5,000 card tests while blocking 1,043 honest buyers. |
| 143 | [143 · Authorization in Sync Engines](chapters/part-26/143-authorization-in-sync-engines/) | syncing the whole workspace leaves 55,360.7 rows a day per device its user may not read, removals that purge every copy 1.9; a 7-day key lease cuts readable data after access ends from 26,666 device-days to 456; claimed-time write checks apply 400 forged writes. |
| 144 | [144 · Inference and Generics](chapters/part-27/144-inference-and-generics/) | with loose signatures the compiler rejects 0 of 8 wrong calls, with generic signatures all 8 and no correct one; without `NoInfer` the typo `dsc` becomes part of the type. |
| 145 | [145 · Narrowing and Discriminated Unions](chapters/part-27/145-narrowing-and-discriminated-unions/) | three fields allow 8 shapes, 4 contradictory, a tagged union 4 and 0; a new state raises 2 compile errors with the union and 0 with a flag; `!!id` does not narrow an array where `!== undefined` does. |
| 146 | [146 · Variance and Assignability](chapters/part-27/146-variance-and-assignability/) | 3 of 7 buggy assignments compile under strict mode; a narrower handler is rejected as a function property and accepted as a method; the accepted array write ends in `d.bark is not a function`. |
| 147 | [147 · Types at the Runtime Boundary](chapters/part-27/147-types-at-the-runtime-boundary/) | with `as Order` all 6 bad payloads get in, 4 throw later and 2 render without an error (`012 units`); a schema rejects all 6 and names the field. |
| 148 | [148 · Conditional and Mapped Types](chapters/part-27/148-conditional-and-mapped-types/) | a URL builder typed `string` rejects 0 of 5 wrong calls, a path type read from the route rejects 5 of 5; a path known only at run time is not checked. |
| 149 | [149 · Type-Check Performance](chapters/part-27/149-type-check-performance/) | skipping library checks takes an empty browser program from 28,192 types to 85 and also silences your own `.d.ts` files; a template of 125,000 combinations does not compile. |
| 150 | [150 · Migrating to TypeScript 6 and 7](chapters/part-27/150-migrating-to-typescript-6-and-7/) | on an old `tsconfig` TypeScript 5 builds and TypeScript 7 refuses 5 settings; with the notes applied 7.1 builds it and still writes CommonJS. |
| 151 | [151 · Types for Published Packages](chapters/part-27/151-types-for-published-packages/) | one shared `.d.ts` types ES module users and fails CommonJS users on `node18`; 4 of 6 small releases break a consumer, including ones that only add. |
| 152 | [152 · Promise Combinators](chapters/part-28/152-promise-combinators/) | two short answers to `Promise.all` are each wrong in 3 of 5 cases: one reorders the results, one resolves with holes. |
| 153 | [153 · Concurrency Limits and Retries](chapters/part-28/153-concurrency-limits-and-retries/) | at a limit of 4 a pool finishes at 50 ms and fixed batches at 80 ms; jitter cuts the busiest retry window from 100 requests to 12. |
| 154 | [154 · Event Emitters](chapters/part-28/154-event-emitters/) | splicing the live array skips the next listener; Node's `EventEmitter` and `EventTarget` disagree in 4 of 5 cases. |
| 155 | [155 · LRU Cache and Memoize](chapters/part-28/155-lru-cache-and-memoize/) | dropping the least recently used entry serves 5 views against 4; JSON cache keys confuse 5 of 5 different calls. |
| 156 | [156 · Deep Clone](chapters/part-28/156-deep-clone/) | the JSON round trip silently changes 7 of 9 values, `structuredClone` 1, and a key loop lets `__proto__` set the copy's prototype. |
| 157 | [157 · Deep Equality](chapters/part-28/157-deep-equality/) | comparing JSON text gets 7 of 9 pairs wrong and a one sided key loop 6. |
| 158 | [158 · The Agent Loop On A Server](chapters/part-29/158-agent-loop-on-a-server/) | a plain loop answers 870 of 963 people and leaves 31 runs that never end; with guards it answers 932 for 88% fewer input tokens. |
| 159 | [159 · Retrieval You Can Measure](chapters/part-29/159-retrieval-you-can-measure/) | 30 word chunks with keyword ranking find 9 of 14 answers; sections ranked two ways and fused find 14. |
| 160 | [160 · The Agent Stream From The Server](chapters/part-29/160-the-agent-stream-from-the-server/) | the screen reads 13 events over 2 connections and the tool runs once. |
| 161 | [161 · An MCP Server That Checks Authorization](chapters/part-29/161-mcp-server-authorization/) | of 7 requests to an MCP server, 2 run a tool and 5 are refused. |
| 162 | [162 · Durable Agent Runs](chapters/part-29/162-durable-agent-runs/) | a run restarted after a redeploy sends 2 refund requests and 1 refund of 40 is paid. |
| 165 | [165 · Webhooks That Arrive Twice](chapters/part-29/165-webhooks-that-arrive-twice/) | a handler that trusts every call sends 217 parcels for 190 paid orders; checking, recording and ordering sends none twice. |
| 167 | [167 · Authorization on Every Object](chapters/part-29/167-authorization-on-every-object/) | an API that stops at signed in lets 96 calls change another organisation; loading every object through one policy lets none. |
| 169 | [169 · Token Budget That Holds](chapters/part-29/169-token-budget-that-holds/) | check then record bills 175333 tokens against a limit of 100000; holding the worst case bills 98731 |
| 171 | [171 · Outbound Requests Without SSRF](chapters/part-29/171-outbound-requests-without-ssrf/) | the word list lets 4 of five attacks through, resolving first lets 2, checking every hop lets 0 |
| 172 | [172 · Outbox That Survives A Crash](chapters/part-29/172-outbox-that-survives-a-crash/) | two writes to two systems disagree after a crash; with an outbox the event is sent twice and applied once |
| 173 | [173 · Money In The Browser](chapters/part-09/173-money-in-the-browser/) | three rounded shares of 100.00 add up to 99.99; two sources of digits for HUF differ by a factor of 100 |
| 174 | [174 · Retrieval That Respects Permissions](chapters/part-29/174-retrieval-that-respects-permissions/) | filtering after the search returns nothing, a shared cache and a stale copy leak; filter first, key by scope, confirm |
| 175 | [175 · Cursor Pagination That Holds](chapters/part-29/175-cursor-pagination-that-holds/) | offset paging repeats and skips when data changes, a time cursor drops ties; a cursor on time and id holds |
| 177 | [177 · An Approval That Still Means Yes](chapters/part-29/177-approval-that-still-means-yes/) | a design round: a yes flag pays the wrong amount, pays twice and never expires; an approval bound to one exact action holds |
| 178 | [178 · A Migration You Can Prove](chapters/part-29/178-migration-you-can-prove/) | a quick import loses money, moves dates and doubles on rerun; strict parsing, keyed writes and reconciliation account for every row |
| 179 | [179 · A Lease That Fences](chapters/part-29/179-lease-that-fences/) | a design round: a paused worker overwrites newer work, even when it asks whether it still holds the lock; fencing and compare and set hold |
| 180 | [180 · A Cache That Stays Honest](chapters/part-29/180-cache-that-stays-honest/) | a design round: a hot key sends a hundred reads to the database, and sharing one load can then serve the old price; generations fix both |
| 181 | [181 · One Limit Across Many Servers](chapters/part-29/181-one-limit-many-servers/) | a design round: counting in each server or reading before writing lets eight times the limit through; five limiters compared at a window edge |
| 182 | [182 · Tree View Selection](chapters/part-03/182-tree-view-selection/) | 9999 ticked files stored as 117 entries by folder and 11 marks; drawing the top boxes takes 36 lookups against 10110 by walking the tree |
| 183 | [183 · Keyboard Shortcuts](chapters/part-03/183-keyboard-shortcuts/) | over five presses, matching key alone or code alone is wrong twice each; the named key is wrong none |
| 184 | [184 · Popover Placement](chapters/part-03/184-popover-placement/) | 578 button positions: always below leaves the menu off screen in 416, flipping alone in 272, flip, size and shift in 0 |
| 185 | [185 · A Deploy That Drains](chapters/part-29/185-a-deploy-that-drains/) | a design round: a release cuts and refuses requests, and closing the server alone is not enough; listening past the routing lag, ending each connection and handing over streams loses none |
| 186 | [186 · An Extraction That Knows When to Ask](chapters/part-29/186-extraction-that-knows-when-to-ask/) | a design round: every reply is valid JSON and many rows are wrong; arithmetic and the customer's records catch most for free, a second read covers the rest, and a sample gives the bound to quote |
| 187 | [187 · A Read That Sees Your Write](chapters/part-29/187-a-read-that-sees-your-write/) | a design round: a saved setting comes back old and the next save loses it; pinning, a commit position in the request, waiting on the replica, and why the position needs a timeline after a failover |
| 189 | [189 · Typing in Any Language](chapters/part-03/189-typing-in-any-language/) | the plain Enter handler sends 2 messages for 1 meant; stripping every mark makes 2 pairs of different words match |
| 190 | [190 · A Swipe That Does Not Fight the Scroll](chapters/part-03/190-swipe-without-fighting-scroll/) | measuring distance alone archives 3 rows nobody asked for and misses 1 flick; the recogniser gets all 7 gestures right |
| 163 | [163 · Flex Item Sizing](chapters/part-16/163-flex-item-sizing/) | flex: 1 gives 170, 170 and 260 px where flex: auto gives 100, 180 and 320; min-width: auto overflows a row by 160 px. |

Tracks: [STUDY_PLAN.md](docs/STUDY_PLAN.md) · [CHEATSHEET.md](docs/CHEATSHEET.md) · [GLOSSARY.md](docs/GLOSSARY.md).

## Designs & mocks

| Design | Proves | Mock |
|--------|--------|------|
| [01 Typeahead](designs/01-typeahead/) | Debounce + abort vs stale paints + cache hits | [Interview 01](interviews/01-typeahead.md) |
| [02 News feed](designs/02-news-feed/) | Virtual window, pages without dups, like rollback | [Interview 02](interviews/02-news-feed.md) |
| [03 Data grid](designs/03-data-grid/) | Scroll window, undo, batched layouts | [Interview 05](interviews/05-data-grid.md) |
| [04 Notifications](designs/04-notifications/) | Coalesce burst, optimistic read, live region | [Interview 04](interviews/04-notifications.md) |

All 38 mocks, each with Senior, Staff and Principal expectations ([LEVELS.md](interviews/LEVELS.md)): [interviews/](interviews/). Quiz: `npm run quiz` (628 MCQs; `npm run quiz -- --level L5` for one difficulty level). Flashcards: [flashcards/frontend-design-mastery.tsv](flashcards/frontend-design-mastery.tsv) (1256), or import [the Anki file](flashcards/frontend-design-mastery.anki.txt) with File → Import (Anki 2.1.54 or later; tags by chapter, level and difficulty). Company loops: [COMPANY_MAPPING.md](docs/COMPANY_MAPPING.md).

## Ace the interview

| When the interviewer says… | Start with |
|---|---|
| Design autocomplete / typeahead | 01, 07, 08, 13, 11 |
| Design an infinite feed | 11, 12, 09, 10, 18 |
| Design a data grid | 11, 04, 05, 15, 35 |
| Why is this page slow? | 03, 04, 05, 07, 17, 20 |
| SSR / hydration bugs | 26, 79 |
| Realtime / offline | 28, 32, 33 |
| Where should this state live? | 42, 43, 44, 48 |
| Design a search or listing page | 48, 46, 13, 12, 18 |
| REST, GraphQL or a BFF? | 47, 07, 46 |
| How do you ship without breaking users? | 49, 50, 53, 56 |
| Design an analytics SDK or flag client | 52, 50, 51, 33 |
| Why is CI flaky and slow? | 54, 55 |
| Design a collaborative editor or whiteboard | 57, 58, 59, 15, 28 |
| Design a video, chart, calendar or map view | 60, 61, 62, 63 |
| Design a microfrontend platform or plan a front-end org | 64, 65, 66, 67, 37 |
| Design a component library, CSS system or plugin API | 68, 69, 70, 71, 40 |
| Design sign-in, sessions or passkeys | 73, 75, 72, 23, 26 |
| Secure third parties, consent or shared memory | 74, 76, 77, 24, 36 |
| Make animation and interaction smooth on slow devices | 78, 83, 04, 05, 20 |
| Speed up navigation and delivery | 80, 81, 82, 79, 06, 17 |
| Make and defend an architecture decision | 84, 85, 79, 65, 67 |
| Organise teams and ownership around the code | 86, 66, 65, 84 |
| Design an AI copilot or chat assistant | 87, 88, 89, 90, 91, 92 |
| Run, debug or cost a fleet of agents | 93, 94, 88, 52 |
| Design a voice assistant | 95, 28, 60, 27 |
| Design an enterprise SaaS app with permissions, tenants and custom fields | 96, 97, 98, 50 |
| Make a large web app feel instant and work offline | 99, 100, 33, 46 |
| Design a spreadsheet, dashboard or workflow builder | 101, 102, 103, 38, 61 |
| Ship a web app as a desktop app | 104, 36, 49, 71 |
| Design an AI assistant that answers from company documents | 106, 105, 96, 111 |
| Design AI editing inside a document or code editor | 107, 105, 113 |
| Design an agent that acts for people on other sites | 108, 109, 110 |
| Serve model features reliably and cheaply, in the cloud or on the device | 111, 112, 105, 113 |
| Let AI agents find, recognize and buy from your store | 114, 115, 109, 108 |
| Give an assistant memory across conversations | 116, 106, 92, 105 |
| Run AI-generated code and label AI-generated content | 117, 118, 90, 36 |
| Make a codebase that coding agents can change safely | 119, 54, 65, 66 |
| Pass an enterprise security review: offboarding, audit, support access | 120, 121, 96, 23 |
| Import and change thousands of records safely | 122, 10, 45, 53 |
| Take card payments or embed your product in other sites | 123, 124, 74, 36 |
| Meet accessibility law and data residency promises | 126, 127, 21, 52 |
| Write TypeScript that catches mistakes, and know what it misses | 144, 145, 146, 147, 148 |
| Keep a TypeScript build fast, upgrade it and publish types that work | 149, 150, 151 |
| Write the primitives a coding round asks for | 152, 153, 154, 155, 156, 157 |
| Encrypt user data so your own servers cannot read it | 125, 75, 99, 23 |
| Stop XSS, clickjacking and cross-site leaks in a large app | 129, 130, 128, 24 |
| Keep sessions and accounts from being taken over | 131, 133, 75, 23 |
| Accept uploads and show user content safely | 132, 129, 36, 122 |
| Publish packages safely and handle a browser incident | 134, 135, 74, 49 |
| Find and rank the threats in a frontend before attackers do | 136, 141, 135, 24 |
| Defend against browser extensions and AI agents acting in the page | 137, 138, 131, 115 |
| Add Google or Apple sign-in without third-party cookies | 139, 75, 120, 23 |
| Stop checkout fraud without tracking people | 142, 133, 76, 115 |
| Prepare for quantum computers and keep synced data authorized | 140, 143, 125, 99 |

## How to study

1. **Predict** a number before running.
2. Run `npm run demo -- NN`.
3. Change one constant; predict again.
4. Read the chapter README; run unit tests.
5. Build both challenges (`challenges.test.ts` fails until you implement them). `npm run progress` shows which you have solved; stuck, compare with the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions).
6. Answer the interview questions out loud.

[STUDY_PLAN.md](docs/STUDY_PLAN.md) · [CHEATSHEET.md](docs/CHEATSHEET.md) · [GLOSSARY.md](docs/GLOSSARY.md) · [llms.txt](llms.txt) · [AGENTS.md](AGENTS.md)

## Quality bar

- Deterministic demos; CI checks README output matches a real run
- Challenges must **fail** on clean `main` (no spoilers)
- TypeScript strict; Node 20+
- Framework-free core chapters
- Every chapter has a seeded property test, a diagram and at least 750 words (enforced by `check:contract`)
- Claims checked one by one against primary sources: [docs/checks/](docs/checks/) records the source, verdict and change for each
- Scheduled, non-blocking: a weekly source-link check (`npm run check:links`: status, pages that moved and dead anchors, with retries; it keeps one issue open, listed by chapter, until the links pass) and nightly mutation testing (`npm run mutate`, ratcheted against `scripts/mutation-baseline.json`)

```bash
npm run ci
npm run site   # builds the static docs site, quiz and flashcards into _site/
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Animesh Pandey
