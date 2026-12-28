# Part 3: Lists and interaction

Chapters 11 to 16, and 164. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 11 | [11 · Virtualized List](11-virtualized-list/) | naive 50000 nodes; virtualized 24 nodes at mid-list (overscan 3). |
| 12 | [12 · Infinite Scroll](12-infinite-scroll/) | fetches 3; pages [p0,p1,p2]; items 6; done=true. |
| 13 | [13 · Typeahead](13-typeahead/) | keystrokes 6; requests 1; cacheHits 1; painted 2. |
| 14 | [14 · Selection & Focus](14-selection-and-focus/) | activeIndex=0; tabIndex=0 count=1; aria-activedescendant=option-0. |
| 15 | [15 · Undo / Redo](15-undo-redo/) | coalesced "hello" → undoDepth 1; 100 edits undo/redo match (len 100). |
| 16 | [16 · Drag & Drop Reorder](16-drag-drop-reorder/) | drag 3→7: abcdefgh → abcefghd; cancel noop; keyboard still a permutation. |
| 164 | [164 · Measured Rows and Scroll Anchoring](164-scroll-anchoring/) | keeping the pixel moves the text 39 times in 40 scroll steps; keeping the row moves it 0 px. |
