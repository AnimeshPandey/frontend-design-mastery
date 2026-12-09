# Cheat sheet (v1.0)

| Chapter | Remember (demo) |
|---|---|
| [01 · Debounce & Throttle](01-debounce-throttle/) | raw 200 calls; debounce 300 ms → 1; throttle 100 ms → 21. |
| [02 · Event Loop](02-event-loop/) | classic order: sync → promise-then → timeout-0. |
| [03 · Critical Rendering Path](03-critical-rendering-path/) | blocking CSS → FCP 210 ms; without CSS → FCP 100 ms. |
| [04 · Layout Thrashing](04-layout-thrashing/) | interleaved 500 layouts; batched 1 layout. |
| [05 · Long Tasks & Yield](05-long-tasks-and-yield/) | processAll max span 10000 ms (0 yields); chunked max span 8 ms (1249 yields). |
| [06 · HTTP Cache Headers](06-http-cache-headers/) | t=30s → HIT (network 0); t=90s → REVALIDATE (validate with ETag). |
| [07 · Request Waterfalls](07-request-waterfalls/) | sequential 600 ms; parallel 200 ms; DAG 400 ms. |
| [08 · Abort, Races & Stale](08-abort-races-and-stale/) | view="ab"; aborted 1; inFlight after abort=0. |
| [09 · Normalized Cache](09-normalized-cache/) | 1 updateEntity → feed/leaderboard/dms all show "Ada Lovelace". |
| [10 · Optimistic UI](10-optimistic-ui/) | optimistic paint 0 ms / confirm 200 ms; pessimistic paint 200 ms. |
| [11 · Virtualized List](11-virtualized-list/) | naive 50000 nodes; virtualized 23 nodes at mid-list (overscan 3). |
| [12 · Infinite Scroll](12-infinite-scroll/) | fetches 3; pages [p0,p1,p2]; items 6; done=true. |
| [13 · Typeahead](13-typeahead/) | keystrokes 6; requests 1; cacheHits 1; painted 2. |
| [14 · Selection & Focus](14-selection-and-focus/) | activeIndex=0; tabIndex=0 count=1; aria-activedescendant=option-0. |
| [15 · Undo / Redo](15-undo-redo/) | coalesced "hello" → undoDepth 1; 100 edits undo/redo match (len 100). |
| [16 · Drag & Drop Reorder](16-drag-drop-reorder/) | drag 3→7: abcdefgh → abcefghd; cancel noop; keyboard still a permutation. |
| [17 · Code Splitting](17-code-splitting/) | initial 60 B (no lazy); cold wait 8 ms; preload wait 0 ms. |
| [18 · Images & CLS](18-images-and-cls/) | unsized CLS 1.0000; reserved CLS 0.0000. |
| [19 · Memory Leaks](19-memory-leaks/) | no cleanup listeners=100; with cleanup listeners=2. |
| [20 · Web Vitals](20-web-vitals/) | LCP=hero-img@900ms; INP 40→260 ms; CLS 0.17. |
| [21 · Accessible Patterns](21-accessible-patterns/) | cycle cancel→confirm→close-x→cancel→close-x; restored=open-modal-btn; announcements=2. |
| [22 · XSS & Safe HTML](22-xss-safe-html/) | innerHTML execs=1; textContent execs=0. |
| [23 · Tokens & Storage](23-tokens-and-storage/) | localStorage stolen=true; httpOnly stolen=false; document.cookie blocked=true. |
| [24 · CSP & Trusted Types](24-csp-and-trusted-types/) | inline blocked=true; string sink rejected=true; TrustedHTML assigns=1. |
| [25 · Client Routing](25-client-routing/) | params 50/50; scroll restores 50; blocked 1. |
| [26 · SSR & Hydration](26-ssr-hydration/) | Date.now → 1 mismatch(es); stable → 0; random×10 → 10. |
| [27 · Web Workers](27-web-workers/) | main blocked 220ms; worker main blocked 2ms. |
| [28 · Realtime Transport](28-realtime-transport/) | naive opens 20; backoff opens 4; SSE replay 2. |
| [29 · React Reconciliation Model](29-react-reconciliation-model/) | same props → 0 child work; prop change → 3 child work. |
| [30 · React Keys, Lists & Effects](30-react-keys-lists-effects/) | index swaps 2; stable swaps 0; leak listeners 5; clean after unmount 0. |
| [31 · React Concurrent Model](31-react-concurrent-model/) | commit order: urgent-click → transition-list; fallback visible 100ms. |
| [32 · Service Worker Cache](32-service-worker-cache/) | cache-first hit ratio 0.71 (5h/2m); skipWaiting clients 4. |
| [33 · Offline Sync & Conflicts](33-offline-sync-conflicts/) | applied 9; conflicts 1; dup skipped on enqueue/replay. |
| [34 · ICU Messages](34-icu-messages/) | PL few(3)="3 elementy"; escaped=2 in safe hello. |
| [35 · RTL Reflow & Layout](35-rtl-reflow-layout/) | physical bugs 2; logical ok 3. |
| [36 · iframe Isolation](36-iframe-isolation/) | scripts blocked=true; spoofAccepted no-check=5 check=0. |
| [37 · Module Federation Tradeoffs](37-module-federation-tradeoffs/) | shared 290000B vs isolated 390000B; remote fail hostUp=true. |
| [38 · Canvas Virtual Grid](38-canvas-virtual-grid/) | DOM 100000 vs canvas draws 324; hit 101:5. |
| [39 · WebGPU Hello Compute](39-webgpu-hello-compute/) | CPU 200ms vs GPU 10ms; fallback=fallback-cpu. |
| [40 · Design Tokens Perf](40-design-tokens-perf/) | css-vars layouts 1; inline layouts 500 (500 components). |
| [41 · Theming Runtime Cost](41-theming-runtime-cost/) | FOUC frames without blocker 2; with blocker 0; contrast fails 1. |
