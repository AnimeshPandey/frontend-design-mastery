# 101 · Formula Engines and Incremental Recalculation

> Level: L5 · Part 21 · Builds on: 27, 43, 38

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/101-formula-engines-and-incremental-recalculation/).
<!-- casebook:end -->

## The problem

A planning tool embeds a spreadsheet of 2,000 rows by 50 columns, 100,000 cells. Ten columns hold inputs and forty hold formulas: calculations along each row, subtotals every 50 rows, summary rows that sum long ranges, and 20 assumption cells (an exchange rate, a growth rate) that thousands of formulas read.

The first version recalculated every formula after every edit: 80,000 evaluations, 400 ms at 5 µs each, so typing a number froze the page. The second version re-evaluated only the cells downstream of the edit, in the order it found them, and the totals came out wrong. On average 1179.6 cells per edit ended with a wrong value: computed before one of their inputs had been updated, or from an input that was itself wrong.

## How it works

![Diagram: parse refs, then dependency graph, then dirty cells](diagram.svg)

**Dirty cells in topological order.** `sheet` builds the grid, and `dependents` turns the formulas' references around into a graph from each cell to the formulas that read it. An edit marks everything reachable from the edited cell as dirty (`reach`), then evaluates the dirty cells so that each comes after all of its inputs. Excel calls that order the calculation chain. In this sheet every reference points to an earlier row or column, so sorting dirty cells by position is a valid order.

Over 1,000 edits this evaluated 1690 cells on average and 14409 at the 95th percentile (the edits to assumption cells), instead of 80,000, and left no wrong values. `discoveryOrder` shows why the order matters. It evaluates the same 1690 cells once each, but in the order a breadth-first search finds them, and 1179.6 of them end up wrong: they read an input that had not been recomputed yet, or one that was itself wrong. Reactive libraries call this a glitch (chapter 43).

Volatile functions such as NOW, RAND, OFFSET and INDIRECT break the graph: NOW and RAND change with no input changing, and an engine cannot know which cells OFFSET and INDIRECT read until they run. So they, and everything downstream of them, recalculate after every edit. 200 volatile cells added 7761 evaluations to the average edit.

**A calculation worker.** `timing` compares where the work runs:

- **On the main thread,** dirty-cell recalculation blocked input for 72.0 ms at the 95th percentile, and 113 of 1,000 edits blocked a frame. Recalculating everything blocks every edit for 400 ms.
- **In a worker** (chapter 27), the main thread only posts the edit (0.1 ms) and stays responsive. Results arrive after 75.1 ms at the 95th percentile: the calculation, two message hops and the changed values.

Google Sheets runs its calculation engine in a Web Worker. Porting that worker from JavaScript to WasmGC made calculation about twice as fast, and at that speed results would arrive here after 39.1 ms.

**Ranges as nodes.** A summary cell that sums 1,500 rows becomes 1,500 dependencies if ranges are expanded into cell edges: 464937 entries for this sheet. Keeping each range as one node stores 149826, but then each changed cell must find the ranges that contain it:

- **Scanning every range** costs 4071547 checks per edit, counting the cascade.
- **Indexing ranges by column** cuts that to 97428. An interval index within each column would cut it further.

## The code

- [`sheet`, `id`, `precedents`, `dependents`](formula-engines-and-incremental-recalculation.ts): a 100,000-cell sheet and its dependency graph
- [`edits`, `reach`, `discoveryOrder`](formula-engines-and-incremental-recalculation.ts): dirty cells, and what evaluating them in the wrong order does
- [`THREADS`, `timing`](formula-engines-and-incremental-recalculation.ts): the main thread against a calculation worker
- [`STORES`, `storage`](formula-engines-and-incremental-recalculation.ts): three ways to store range references

## Run it

```bash
npx tsx chapters/part-21/101-formula-engines-and-incremental-recalculation/demo.ts
npx vitest run 101-formula-engines-and-incremental-recalculation
```

<!-- demo-output:start -->
```text
MODEL: a 2,000 x 50 sheet (100,000 cells): 10 input columns, 40 formula columns, subtotals every 50 rows, 20 assumption cells, summary rows over long ranges
[1/3] Formula cells evaluated per edit, over 1,000 edits (113 to assumption cells), at 5 µs per evaluation
strategy                                       evaluations, average  95th percentile  time, 95th percentile  cells left with a wrong value, average
---------------------------------------------  --------------------  ---------------  ---------------------  --------------------------------------
recalculate every formula                      80000                 80000            400.0 ms               0.0
evaluate dirty cells once, in the order found  1690                  14409            72.0 ms                1179.6
mark dirty, evaluate in topological order      1690                  14409            72.0 ms                0.0
the same, with 200 volatile cells              9451                  18100            90.5 ms                0.0
[2/3] Where the calculation runs: the same 1,000 edits
where                                     input blocked, 95th percentile  results on screen, 95th percentile  edits that block a frame
----------------------------------------  ------------------------------  ----------------------------------  ------------------------
main thread, recalculate everything       400.0 ms                        400.0 ms                            1000
main thread, dirty cells in order         72.0 ms                         72.0 ms                             113
calculation worker, dirty cells in order  0.1 ms                          75.1 ms                             0
calculation worker, twice as fast         0.1 ms                          39.1 ms                             0
[3/3] Storing range references: 1,960 ranges, including 400 summary ranges of 100 rows or more
store                                  dependency entries  range checks per edit, cascade included
-------------------------------------  ------------------  ---------------------------------------
expand every range into cell edges     464937              0
one node per range, scan all ranges    149826              4071547
one node per range, indexed by column  149826              97428

RESULT: recalculating all 80000 formulas costs 400 ms per edit; dirty cells in topological order evaluate 1690 on average and 14409 at the 95th percentile
        evaluating dirty cells once in the order they were found left 1179.6 cells per edit with a wrong value; 200 volatile cells add 7761 evaluations to the average edit
        on the main thread 113 of 1000 edits blocked a frame; a calculation worker kept input free (0.1 ms) with results after 75.1 ms at the 95th percentile, 39.1 ms when twice as fast
        expanding ranges stores 464937 dependency entries; range nodes store 149826 and, indexed by column, check 97428 ranges per edit instead of 4071547
```
<!-- demo-output:end -->
## Trade-offs

Incremental recalculation needs the dependency graph in memory and up to date as people type formulas, insert rows and paste ranges. A worker keeps typing smooth, but it adds a hop to every result and needs a rule for edits that arrive while a calculation is running: cancel and restart, or finish and recalculate the new dirty cells. The grid (chapter 38) must show cells as pending while results are in flight. Volatile functions are convenient for users and expensive for everyone, so spreadsheet guides suggest non-volatile alternatives, such as INDEX in place of OFFSET.

**Model limits:** a fixed 5 µs per evaluation whatever the formula, references only to earlier rows or columns (so position order is topological), edits to values but never to formulas, no array formulas, no calculation cancelled part-way, and a flat 0.1 ms per message and 0.2 µs per changed value.

## How it's done in production

- [web.dev: why Google Sheets ported its calculation worker from JavaScript to WasmGC](https://web.dev/case-studies/google-sheets-wasmgc): the calculation engine in a Web Worker, and about twice the speed
- [Microsoft: Excel recalculation](https://learn.microsoft.com/en-us/office/client-developer/excel/excel-recalculation): the dependency tree, the calculation chain, dirty cells and volatile functions
- [HyperFormula: dependency graph](https://handsontable.com/docs/hyperformula/guide/dependency-graph.html): cells and ranges in the graph, and optimizations for large ranges

## Interview angle

1. Why not recalculate every formula on each edit? *Hint:* 80,000 evaluations is 400 ms at 5 µs each; dirty cells averaged 1690. *Follow-up:* When is a full recalculation still the right call?
2. What is a glitch in incremental recalculation? *Hint:* A cell computed before one of its inputs; discovery order left 1179.6 wrong cells per edit. *Follow-up:* How does a topological order prevent it?
3. Why are volatile functions expensive? *Hint:* The graph cannot see what changes them (the clock, chance, a reference built at run time), so they and their dependents recalculate on every edit, 7761 more cells on average here. *Follow-up:* How would you show a user what they cost?
4. Main thread or worker for the calculation? *Hint:* In a worker input stays free; on the main thread 113 of 1,000 edits blocked a frame. *Follow-up:* What happens to an edit that arrives during a calculation?
5. How would you detect a circular reference? *Hint:* A topological sort of the affected cells that cannot finish; walk back through the cells left over to name the loop. *Follow-up:* Should the cycle reject the edit or show an error in the cells?
6. How do you store a reference to `A1:A100000`? *Hint:* As one range node, not 100,000 edges, with an index to find the ranges that contain a changed cell. *Follow-up:* What happens to ranges when a row is inserted?
7. What would compiling the engine to WasmGC change? *Hint:* Google Sheets measured about twice the speed of its JavaScript worker; results here would arrive in 39.1 ms instead of 75.1. *Follow-up:* What would you measure before porting an engine?
8. How do you find the references in a formula? *Hint:* A tokenizer that skips string literals and function names, and reads `$` markers for absolute rows and columns. *Follow-up:* How do absolute and relative references change when a formula is copied?

## Red flags

- Recalculating every formula on every keystroke
- Evaluating dirty cells in the order they were found
- Calculation on the main thread for large sheets
- Volatile functions where a static reference would do
- Ranges expanded into one edge per cell
- A formula parser that finds `A1` inside a string

## Challenges

1. **`parseRefs`**: return the cell and range references in a formula, in order, with zero-based columns and rows and the `$` markers. Skip text in double quotes (where `""` is an escaped quote), function names such as `LOG10(`, numbers such as `1E5`, and rows below 1.
2. **`recalcOrder`**: given each formula cell's inputs and the cells that changed, return every cell that must be recalculated, changed formulas included, each after its inputs, with earlier rows and then earlier columns first among cells that are ready. If the affected cells contain a cycle, return it as a closed list in which each cell reads the one before it; a cycle elsewhere in the sheet does not matter.

```bash
npx vitest run --config vitest.challenges.config.ts 101-formula-engines-and-incremental-recalculation
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/101-formula-engines-and-incremental-recalculation).

## Go further

- [Chapter 27](../../part-06/27-web-workers/) (web workers): moving the engine off the main thread
- [Chapter 43](../../part-13/43-reactivity-models/) (reactivity models): glitches, push and pull
- [Chapter 38](../../part-11/38-canvas-virtual-grid/) (canvas virtual grid): drawing 100,000 cells
- [Chapter 98](../98-metadata-driven-applications/) (metadata-driven applications): the same dependency graph for form rules
