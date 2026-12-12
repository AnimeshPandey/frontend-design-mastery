# Part 15: Collaboration, editors and media

Chapters 57 to 63. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 57 | [57 · CRDT & OT Basics](57-crdt-and-ot-basics/) | index edits agree in 0 of 1000 delivery orders; sequence CRDT agrees and keeps every edit in 1000. |
| 58 | [58 · Rich Text Document Model](58-rich-text-document-model/) | unnormalized model breaks invariants in 1000 of 1000 states; mapped selection 1000 of 1000, raw offsets 15. |
| 59 | [59 · Scene Graph & Canvas Editor](59-scene-graph-and-canvas-editor/) | 100,000 shapes: linear hit test checks 73354, grid 9.14; a move repaints 10.22 shapes. |
| 60 | [60 · Adaptive Bitrate & Media Pipeline](60-adaptive-bitrate-and-media-pipeline/) | 60 s buffer: throughput rule 18 stalls, buffer-based 0; 12 s buffer: 93 vs 188. |
| 61 | [61 · Time-Series Downsampling & Charts](61-timeseries-downsampling-and-charts/) | 1,000,000 points to 2,000: LTTB keeps 20 of 20 spikes, stride 1. |
| 62 | [62 · Calendar Layout & Time](62-calendar-layout-and-time/) | 200 events in 33 columns, not 200; daily 09:00 stored in UTC drifts on 238 of 365 days, zoned 0. |
| 63 | [63 · Map Tiles & Spatial Rendering](63-map-tiles-and-spatial-rendering/) | 1-tile prefetch ring cuts blank tile-frames from 3785 to 567 for 232 more requests. |
