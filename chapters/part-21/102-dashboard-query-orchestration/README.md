# 102 · Dashboard Query Orchestration

> Level: L5 · Part 21 · Builds on: 07, 46, 61, 82

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/102-dashboard-query-orchestration/).
<!-- casebook:end -->

## The problem

A marketing analytics product has a dashboard of 24 widgets over three datasets: orders, sessions and ad spend. There are four totals, charts by day, channel and region, two top-10 lists, and two charts filtered to one region. The widgets were added one at a time, and each one fetches its own data when it mounts.

So opening the dashboard sends 24 queries to a warehouse that runs 4 at a time. The 8 widgets above the fold were ready after 4.01 s, because their queries waited behind widgets nobody had scrolled to. Clicking a channel to filter the rest of the dashboard sends every query again: even after merging them, each click took 3.45 s.

## How it works

![Diagram: widgets, then query planner, then Arrow results](diagram.svg)

**Merge queries before sending them.** Each widget declares what it needs: a dataset, the columns to group by, its measures and its filters. `mergeExact` combines widgets that share the dataset, the grouping and the filters into one query that returns all their measures. The revenue total and the order count become one query, and so do sessions by day and users by day. A top-10 list keeps its own query, because its limit applies to its own ranking. That cut 24 requests to 17 and warehouse time from 14.6 s to 10.7 s. Grafana offers a manual version of this: its Dashboard data source lets one panel reuse another panel's result set.

**Run what is visible first.** `load` sends the merged queries to 4 warehouse slots. In page order, the widgets above the fold were ready after 2.91 s; with their queries sent first, after 1.52 s. The whole dashboard still took about 3.5 s, but people look at the top first. This is the request waterfall of chapter 07 in another place: the order of the queue decides what people wait for.

**Columnar results.** `decode` compares a million rows as JSON objects with the same rows as Apache Arrow record batches. Compressed, they are a similar size on the wire (13.1 MB and 11.0 MB). JSON took 350 ms to parse on the main thread and 265.0 MB of memory, one object per row. Arrow keeps each column's values in contiguous buffers, so after decompression a chart reads them directly: 22 ms and 22.0 MB. At 1,000 rows the difference does not matter; at 100,000 it is 35 ms against 2.5 ms.

**Cross-filtering.** Clicking a channel in one chart filters every other widget. `crossFilters` compares three approaches over 30 clicks, one every 5 s:

- **Querying the server on every click** costs nothing up front and 3.45 s per click.
- **A local extract** of 2,000,000 rows as Arrow, queried with DuckDB-Wasm, answers a click in about 0.6 s. But the extract and the engine are 29.0 MB, ready after 12.1 s, so the first click waited 7.7 s.
- **Querying the server until the extract arrives** answered the first click in 3.6 s and averaged 0.79 s.

Mosaic, a visualization framework from the University of Washington, is built on these ideas. Each chart publishes its data needs as queries to a central coordinator, which can rewrite them, cache the results and resolve selections into cross-filters. For interactions it can pre-aggregate the data into small materialized views.

## The code

- [`DASHBOARD`, `ABOVE_FOLD`](dashboard-query-orchestration.ts): 24 widgets in the order they were created, and the 8 people see first
- [`mergeExact`](dashboard-query-orchestration.ts): one query for widgets with the same dataset, grouping and filters
- [`PLANS`, `load`](dashboard-query-orchestration.ts): sending queries to 4 warehouse slots, in page order or visible first
- [`decode`](dashboard-query-orchestration.ts): JSON rows against Arrow record batches
- [`FILTERING`, `crossFilters`](dashboard-query-orchestration.ts): cross-filtering on the server, on a local extract, or both

## Run it

```bash
npx tsx chapters/part-21/102-dashboard-query-orchestration/demo.ts
npx vitest run 102-dashboard-query-orchestration
```

<!-- demo-output:start -->
```text
MODEL: a marketing dashboard with 24 widgets over three datasets (orders, sessions, ads), stored in the order they were created; 8 are above the fold
[1/3] Loading the dashboard: 4 warehouse slots, 80 ms round trip, 400-900 ms per query, averaged over 200 loads
plan                                   requests  visible widgets ready  all widgets ready  warehouse time
-------------------------------------  --------  ---------------------  -----------------  --------------
one request per widget, in page order  24        4.01 s                 4.64 s             14.6 s
merged queries, in page order          17        2.91 s                 3.55 s             10.7 s
merged queries, visible widgets first  17        1.52 s                 3.45 s             10.7 s
[2/3] One result set, as JSON rows or as Apache Arrow record batches
rows     format  over the wire  time to decode  memory after decoding
-------  ------  -------------  --------------  ---------------------
1000     JSON    13.1 KB        0.3 ms          265.0 KB
1000     Arrow   11.0 KB        0.3 ms          22.0 KB
100000   JSON    1.3 MB         35.0 ms         26.5 MB
100000   Arrow   1.1 MB         2.5 ms          2.2 MB
1000000  JSON    13.1 MB        350.0 ms        265.0 MB
1000000  Arrow   11.0 MB        22.3 ms         22.0 MB
[3/3] Cross-filtering: 30 clicks, 5 s apart from opening the dashboard, each refreshing every merged query
approach                                      downloaded up front  local engine ready after  first click answered after  average time per click  waiting over 30 clicks  rows on the device
--------------------------------------------  -------------------  ------------------------  --------------------------  ----------------------  ----------------------  ------------------
query the server on every click               0.0 KB               0.0 s                     3.61 s                      3.45 s                  103.4 s                 0
query a local extract with DuckDB-Wasm        29.0 MB              12.1 s                    7.70 s                      0.90 s                  27.1 s                  2000000
server until the extract arrives, then local  29.0 MB              12.1 s                    3.61 s                      0.79 s                  23.8 s                  2000000

RESULT: merging compatible queries cut 24 requests to 17 and all widgets from 4.64 s to 3.55 s; running visible widgets first brought them to 1.52 s from 2.91 s
        a million rows as JSON took 350 ms to parse and 265.0 MB of memory; as Arrow, 22 ms and 22.0 MB
        cross-filtering on the server took 3.45 s a click; a local extract averaged 0.90 s after 29.0 MB up front but answered the first click after 7.7 s; using the server until the extract arrived, 3.6 s and 0.79 s on average
```
<!-- demo-output:end -->
## Trade-offs

A query planner moves the decision of what to fetch from each widget to one place. That is what makes merging and ordering possible, and it is also a new piece every widget depends on: one wrong merge breaks several charts at once. Merged queries return more columns than any one widget needs, and a roll-up (a coarser widget served from a finer query) returns more rows. Arrow needs a decoder in the bundle and a server that can produce it. A local extract trades a large download, device memory and a copy of the data outside the warehouse's access rules for fast clicks; the authorization rules of chapter 96 must be applied before the extract leaves the server, so it holds only rows the user may see.

**Model limits:** query time depends only on the dataset and the number of measures; the warehouse runs exactly 4 queries at a time with no queueing elsewhere; one fixed compression ratio and decode speed per format; local queries scale linearly with rows; every click refreshes every merged query; no result caching between loads (chapter 46).

## How it's done in production

- [Mosaic: what is Mosaic?](https://idl.uw.edu/mosaic/what-is-mosaic/): clients publish queries to a coordinator that optimizes them, caches results and resolves cross-filters
- [Mosaic: why Mosaic?](https://idl.uw.edu/mosaic/why-mosaic/): pre-aggregated materialized views for interaction, and the limits of DuckDB-Wasm
- [Cube: matching queries with pre-aggregations](https://docs.cube.dev/docs/pre-aggregations/matching-pre-aggregations#matching-algorithm): a rollup can serve a coarser query only if its leaf measures are additive
- [Grafana: data sources](https://grafana.com/docs/grafana/latest/datasources/): the Dashboard data source, which reuses another panel's result set
- [DuckDB-Wasm: analytical SQL in the browser](https://duckdb.org/2021/10/29/duckdb-wasm.html): an in-process database compiled to WebAssembly that speaks Arrow
- [Apache Arrow: columnar format](https://arrow.apache.org/docs/format/Columnar.html): contiguous buffers per column and zero-copy access

## Interview angle

1. A dashboard with 24 widgets takes 4.6 s to load. Where do you start? *Hint:* Count the queries and look at the order they run in; 24 requests merged to 17, visible ones first. *Follow-up:* What would you log per widget to find the slow ones?
2. When can two widgets share a query? *Hint:* Same dataset, filters and grouping; a top-N list keeps its own because its limit is its own. *Follow-up:* What changes if one widget has an extra filter?
3. Can a total be served from a query grouped by day? *Hint:* Only if every measure is additive: sums and counts roll up, averages and distinct counts do not. *Follow-up:* How would you roll up an average?
4. Why does query order matter if the total time barely changes? *Hint:* Visible widgets went from 2.91 s to 1.52 s when their queries went first. *Follow-up:* How does the planner know what is visible?
5. JSON or Arrow for a million rows? *Hint:* Similar on the wire compressed, but 350 ms against 22 ms to decode and 265 MB against 22 MB in memory. *Follow-up:* At what size would you not bother?
6. What does a cross-filter click refresh? *Hint:* Every other widget that has the clicked dimension, never the widget clicked, which keeps all its values and shows the selection. *Follow-up:* How do you combine two selections on the same dimension?
7. When is a local extract worth it? *Hint:* Many clicks on the same data: 0.6 s a click once a 29 MB download is ready, after 12.1 s. *Follow-up:* What must happen to row-level security before the extract leaves the server?
8. Where does the query planner live: in each widget, the page or the server? *Hint:* Somewhere that sees every widget's needs at once, like Mosaic's coordinator. *Follow-up:* How do widgets added by customers register their needs?

## Red flags

- Each widget fetching its own data on mount
- Queries sent in the order widgets were created
- A million rows parsed as JSON on the main thread
- Cross-filter clicks that re-query the widget that was clicked
- A local extract that skips row-level security
- Averages rolled up from averages

## Challenges

1. **`planQueries`**: plan queries with roll-ups. Widgets with the same dataset and filters, and no limit, may share a query whose grouping contains theirs, if the grouping is exactly theirs or every measure of the widget is additive (`sum:` or `count:`). Place widgets from the finest grouping to the coarsest (input order within a level); each joins the first query that fits or starts a new one. Return the queries ordered by their earliest widget, with measures sorted and widgets in input order.
2. **`crossFilter`**: apply a click or a clear to the cross-filter state and return the new state and the widgets to refresh. A plain click selects one value, or clears a widget's selection if it was exactly that value; an additive click toggles the value. A selection filters every other widget that has its dimension; refresh the widgets whose filters changed, in input order. Never mutate the old state.

```bash
npx vitest run --config vitest.challenges.config.ts 102-dashboard-query-orchestration
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-21/102-dashboard-query-orchestration).

## Go further

- [Chapter 07](../../part-02/07-request-waterfalls/) (request waterfalls): why queue order decides what people wait for
- [Chapter 46](../../part-13/46-query-cache-and-invalidation/) (query cache and invalidation): caching results between loads and filters
- [Chapter 61](../../part-15/61-timeseries-downsampling-and-charts/) (time-series downsampling and charts): returning fewer points per chart
- [Chapter 82](../../part-18/82-http-transport-and-prioritization/) (HTTP transport and prioritization): priorities for requests in flight
