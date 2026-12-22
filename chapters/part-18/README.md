# Part 18: Advanced rendering and delivery

Chapters 78 to 83. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 78 | [78 · Animation Pipeline](78-animation-pipeline/) | animating left/top drops 50 of 120 frames, a compositor transform 0; explicit Euler springs reach 6.51e+3 with 250 ms frames, substeps stay at 1.000. |
| 79 | [79 · Server Components & Islands](79-rsc-and-islands/) | full hydration ships 327 KB and hydrates 1220 nodes, islands 106 KB and 160; 3 of 8 props cannot cross a client boundary. |
| 80 | [80 · Prefetch, Prerender & bfcache](80-prefetch-prerender-and-bfcache/) | prefetching every link: 147 ms but 850 KB wasted a navigation, hover 273 ms for 120 KB; an unload listener (still a blocker in desktop Firefox) turns 10 ms back navigations into 453 ms. |
| 81 | [81 · CDN & Edge Architecture](81-cdn-and-edge-architecture/) | a normalised key lifts the edge hit rate from 33.8% to 60.4%, a shield cuts origin requests to 24542; Vary: Cookie hits 0.3%. |
| 82 | [82 · HTTP Transport & Prioritization](82-http-transport-and-prioritization/) | HTTP/2 without priorities paints the hero at 3569 ms against 1832 ms on HTTP/1.1, 880 ms with fetchpriority; loss holds back 19 of 31 resources on TCP, 0 on QUIC. |
| 83 | [83 · Adaptive Loading & Device Tiers](83-adaptive-loading-and-device-tiers/) | the full page loads in 14.7 s at p75 and kills 1009 tabs; lite first with a measured upgrade loads in 2.6 s, kills 0 and gives 40% the full page. |
