# Interview 05 · Design a spreadsheet-style data grid

> 45-minute frontend system design mock. Chapters: 04, 05, 11, 14, 15, 27. Paired design: [designs/03-data-grid](../designs/03-data-grid/).

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Size, editing, undo, sorting, formulas, accessibility |
| Estimate | 5 | Cell count, nodes, sort cost |
| API and client model | 5 | Range reads, cell patches, versions |
| Component tree | 10 | Windowed rows and columns, focus model |
| Deep dives | 15 | Windowing, layout cost, undo, focus, sorting off the hot path |
| Wrap | 5 | Clipboard, formulas, ARIA grid |

## Clarifying questions

1. How big is the sheet? → 10,000 rows by 50 columns, so 500,000 cells.
2. Can users edit cells? → Yes, with undo and redo.
3. What sorting is needed? → Sort by one column at a time.
4. Which devices? → Desktop first, mouse and keyboard.
5. Is there a formula engine? → Out of scope; cells hold plain values.
6. Is it collaborative? → Single-user for now, but the cell patch API carries versions.
7. How are huge sheets loaded? → In ranges of rows and columns, not as one payload.
8. What accessibility is required? → Full keyboard navigation and screen reader support.
9. Does it paste from the clipboard? → Yes, tab-separated text into a range.

## Client-cost estimate

- **Cells:** 500,000 cells cannot all be mounted, so window rows and columns. A 1080p viewport shows about 27 rows by 12 columns, which is 324 cells.
- **Network:** load ranges of about 200 rows by 20 columns and prefetch the neighbours as the user scrolls.
- **Main thread:** sorting 10,000 strings in a click handler risks a long task, so chunk it or move it to a worker.
- **Memory:** 500,000 cells at about 50 bytes each is roughly 25 MB of values, which is acceptable if styles are shared.

## API and client model

- `GET /sheets/:id/cells?rowStart=&rowEnd=&colStart=&colEnd=` returns the cells in a rectangle with their versions.
- `PATCH /sheets/:id/cells` sends `[{ row, col, value, baseVersion }]` and returns conflicts.
- Client state: a sparse map keyed by row and column, a selection and active cell, and a command history for undo.

## Component tree

```text
GridRoute
  GridViewport (scroll container + spacer)
    WindowedRows (row range)
      Cell (column range, role=gridcell)
  ActiveCellEditor
  FocusModel (active row and column)
HistoryStack (commands with invert) + SortWorker
```

## Deep dives

- [11 virtualized list](../chapters/part-03/11-virtualized-list/): 50,000 rows mount only 23 nodes at mid-list, and the same windowing applied to columns turns 500,000 cells into a window of a few hundred.
- [04 layout thrashing](../chapters/part-01/04-layout-thrashing/): interleaving reads and writes costs 500 forced layouts against 1 when batched, so measure cells in one pass before writing styles.
- [15 undo and redo](../chapters/part-03/15-undo-redo/): coalesced typing gives an undo depth of 1 and 100 edits undo and redo to the same state, so cell edits become inverse commands.
- [14 selection and focus](../chapters/part-03/14-selection-and-focus/): one tabIndex of 0 and an active index keep the grid a single tab stop while arrows move the active cell.
- [05 long tasks and yield](../chapters/part-01/05-long-tasks-and-yield/): one 10,000 ms task becomes chunks with a longest span of 8 ms, so a sort can yield between chunks.
- [27 web workers](../chapters/part-06/27-web-workers/): the same parse blocks the main thread for 220 ms locally and 2 ms through a worker pool, which decides where the sort runs.

The design demo shows the window at mid-scroll with 28 nodes, batched layouts of 1 against 200 interleaved, and undo restoring an empty cell.

## Accessibility and security

Use the ARIA grid pattern: `role=grid`, rows and cells with `aria-rowindex` and `aria-colindex`, and a single tab stop with arrow-key movement. Because virtualization hides offscreen cells, expose `aria-rowcount` and `aria-colcount` so the full size is announced. Pasted text is untrusted: treat every cell as text, never as markup, and validate length and type before sending patches. Undo history may hold deleted sensitive values, so clear it on sign-out.

## Wrap

Clipboard paste maps rows and columns onto the active range, formulas and cross-sheet references are out of scope, and the grid pattern keeps screen reader users oriented. Track INP on edits, scroll jank, memory per sheet and the share of sorts that ran off the main thread.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Virtualizes rows and columns, keeps cell selection by id and avoids layout thrashing while scrolling.
- **Senior:** Breaks sort and filter of 100,000 rows into chunks or a worker so no task blocks input over 50 ms.
- **Senior:** Implements the grid keyboard pattern with roving focus and supports undo for edits.
- **Staff:** Designs a column and cell renderer API that other teams extend without forking the grid.
- **Staff:** Defines which work runs on the server (sort, filter, aggregate) and the API contract for it.
- **Staff:** Sets performance budgets per interaction (scroll, edit, sort) and tests them in CI.
- **Principal:** Decides build versus buy for the grid by feature gap, licence cost and long-term ownership.
- **Principal:** Weighs a DOM grid against canvas rendering by accessibility cost and maximum dataset size.
- **Principal:** Sets the rule for when a team may build a bespoke table instead of using the shared grid.

## Red flags

- Mounting all 500,000 cells as DOM nodes
- Reading cell geometry inside the loop that writes styles
- Sorting 10,000 rows synchronously in a click handler
- Storing a full document snapshot for every keystroke of undo
- tabIndex on every cell, or no keyboard model at all

## Follow-ups

1. How would you support column resize without re-measuring every cell?
2. What changes if rows have variable heights?
3. How do you keep the active cell mounted when the user scrolls away?
4. How would you handle two users editing the same cell?
5. When would canvas beat a windowed DOM grid here?
6. How do you test the sort worker with a fake clock?
