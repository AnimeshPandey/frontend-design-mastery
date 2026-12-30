# Part 3: Lists and interaction

Chapters 11 to 16, 164, 182 to 184, 189 and 190. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 11 | [11 · Virtualized List](11-virtualized-list/) | naive 50000 nodes; virtualized 24 nodes at mid-list (overscan 3). |
| 12 | [12 · Infinite Scroll](12-infinite-scroll/) | fetches 3; pages [p0,p1,p2]; items 6; done=true. |
| 13 | [13 · Typeahead](13-typeahead/) | keystrokes 6; requests 1; cacheHits 1; painted 2. |
| 14 | [14 · Selection & Focus](14-selection-and-focus/) | activeIndex=0; tabIndex=0 count=1; aria-activedescendant=option-0. |
| 15 | [15 · Undo / Redo](15-undo-redo/) | coalesced "hello" → undoDepth 1; 100 edits undo/redo match (len 100). |
| 16 | [16 · Drag & Drop Reorder](16-drag-drop-reorder/) | drag 3→7: abcdefgh → abcefghd; cancel noop; keyboard still a permutation. |
| 164 | [164 · Measured Rows and Scroll Anchoring](164-scroll-anchoring/) | keeping the pixel moves the text 39 times in 40 scroll steps; keeping the row moves it 0 px. |
| 182 | [182 · Tree View Selection](182-tree-view-selection/) | 9999 ticked files stored as 117 entries by folder and 11 marks; drawing the top boxes takes 36 lookups against 10110 by walking the tree |
| 183 | [183 · Keyboard Shortcuts](183-keyboard-shortcuts/) | over five presses, matching key alone or code alone is wrong twice each; the named key is wrong none |
| 184 | [184 · Popover Placement](184-popover-placement/) | 578 button positions: always below leaves the menu off screen in 416, flipping alone in 272, flip, size and shift in 0 |
| 189 | [189 · Typing in Any Language](189-typing-in-any-language/) | the plain Enter handler sends 2 messages for 1 meant; stripping every mark makes 2 pairs of different words match |
| 190 | [190 · A Swipe That Does Not Fight the Scroll](190-swipe-without-fighting-scroll/) | measuring distance alone archives 3 rows nobody asked for and misses 1 flick; the recogniser gets all 7 gestures right |
