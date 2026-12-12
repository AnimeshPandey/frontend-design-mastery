# Interview 26 · Design a self-serve analytics dashboard builder

> 45-minute frontend system design mock. Level: L6. Chapters: 61, 96, 97, 101, 102.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who builds and who views, data size, embedding, calculated fields, sharing, row-level access |
| Estimate | 5 | Widgets per dashboard, queries per load, rows per result, points per chart, formula cells |
| API and client model | 5 | Dashboard, query, extract and permission endpoints; result format; client caches |
| Component tree | 10 | Shell, query planner, widget grid, chart and table widgets, filters, editor |
| Deep dives | 15 | Query planning, result format, cross-filtering, calculated fields, downsampling, tenants and access |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. Who builds dashboards, and who looks at them? → Analysts and marketers build them; executives and customer teams view them, often on laptops in meetings.
2. Where does the data live? → A cloud warehouse with tables of hundreds of millions of rows; queries take 0.4 to 1 s each and the warehouse runs a few at a time per customer.
3. How big are dashboards? → Usually 10 to 25 widgets; the largest have 40.
4. Is it embedded? → Yes: customers embed dashboards in their own products, with their brand and their users.
5. Can builders write formulas? → Calculated fields and table columns with spreadsheet-style formulas that reference other columns and totals.
6. How interactive is it? → Filters for the whole dashboard, and clicking a bar or a row filters the other widgets.
7. Who may see which rows? → Row-level access: a regional manager sees only their region, and shared dashboards respect the viewer's access, not the builder's.
8. How fresh must data be? → Within 15 minutes for most widgets; some live counters within a minute.
9. Are there exports? → Scheduled PDF and CSV exports, and a link that opens the dashboard with the same filters.
10. Which devices? → Desktop first; dashboards must be readable on a phone.

## Client-cost estimate

- **Queries:** 24 widgets each fetching their own data is 24 queries against a warehouse that runs 4 at a time; merging compatible ones and sending visible widgets first matters more than any rendering work.
- **Results:** a table widget can return 100,000 rows; as JSON that is tens of megabytes of objects to parse on the main thread, as columnar batches a few megabytes read in place.
- **Charts:** a year of minute-level data is 525,600 points per series; a chart 1,000 px wide needs about 2,000.
- **Calculated fields:** a 2,000-row table with 40 formula columns is 80,000 formula cells to keep up to date as filters change.
- **Cross-filtering:** every click refreshes most widgets; server round trips of several seconds per click make exploration impossible.

## API and client model

- `GET /dashboards/{id}` returns the layout, widget definitions, filters and the version; `PUT /dashboards/{id}` saves with that version.
- `POST /query` takes a batch of merged query specs and returns Apache Arrow record batches, one stream per query.
- `GET /extracts/{dashboardId}?filters=…` returns a columnar extract for local cross-filtering, already restricted to rows the viewer may see.
- `POST /authz/check` checks the viewer's access to the dashboard and its datasets in one batch.
- Client state: the dashboard definition, results by query key (dataset, grouping, filters, viewer's access scope), the cross-filter selections, the formula graph for calculated fields, and the tenant's theme and entitlements.

## Component tree

```text
DashboardShell (tenant theme, entitlements, viewer access)
  QueryPlanner (collects widget needs, merges queries, orders by visibility, caches by key)
  FilterBar (dashboard filters, synced to the URL)
  CrossFilterState (selections per widget; decides which widgets refresh)
  WidgetGrid
    ChartWidget (downsampled series, drawn on canvas above a point threshold)
    TableWidget (virtualized grid; calculated columns evaluated in a worker)
    KpiWidget
  Editor (drag and resize widgets, query builder, formula editor with reference checking)
  ShareDialog (viewers, embed settings, scheduled exports)
```

## Deep dives

- [102 dashboard query orchestration](../chapters/part-21/102-dashboard-query-orchestration/): merging compatible queries cut 24 requests to 17, and sending visible widgets first brought them to 1.52 s from 2.91 s; a million rows as JSON took 350 ms and 265.0 MB, as Arrow 22 ms and 22.0 MB; cross-filtering on the server took 3.45 s a click, against 0.90 s on average with a local extract after 29.0 MB up front. So a query planner sits between widgets and the warehouse, results are columnar, and cross-filters use the server until an extract arrives.
- [101 formula engines and incremental recalculation](../chapters/part-21/101-formula-engines-and-incremental-recalculation/): recalculating all 80000 formulas costs 400 ms per edit while dirty cells in topological order evaluate 1690 on average, and evaluating them in the order found left 1179.6 cells wrong; on the main thread 113 of 1000 edits blocked a frame. So calculated fields build a dependency graph, recalculate dirty cells in order, and run in a worker.
- [61 time-series downsampling and charts](../chapters/part-15/61-timeseries-downsampling-and-charts/): reducing a million points to 2,000, LTTB kept 20 of 20 spikes against 1 for stride sampling. So the server downsamples each series to the chart's width with LTTB, and a zoom asks for a new range.
- [96 authorization in the UI](../chapters/part-21/96-authorization-in-the-ui/): checks on any replica leaked new content in 37 of 400 revocations while a consistency token leaked none, and one batch of checks took 86 ms against 2789 ms one at a time. So access is checked in one batch per dashboard with a consistency token, and the server applies row-level access inside every query and extract.
- [97 multi-tenant SaaS front ends](../chapters/part-21/97-multi-tenant-saas-frontends/): cache keys without the tenant showed another tenant's rows in 9231 of 28062 renders, and fetching the theme after start showed the default brand for 1467 ms at the 75th percentile, against 0 ms when inlined at the edge. So query cache keys include the tenant and the viewer's access scope, and embedded dashboards get their theme inlined.

## Accessibility and security

Every chart has a data-table alternative and a text summary of its trend; colour is never the only way to tell series apart, and the palette meets contrast in both themes. Cross-filter selections are buttons with a pressed state and can be cleared by keyboard. Widgets announce when they finish loading only if the user asked for that widget. Row-level access is enforced by the server in every query and extract; the client never filters rows for security. Formulas are parsed and evaluated in the engine, never with `eval`. Embedded dashboards use short-lived tokens scoped to one dashboard and one viewer.

## Wrap

Put a query planner between widgets and the warehouse: merge compatible queries, run visible widgets first, cache by a key that includes tenant and access scope. Return columnar results, downsample series to the chart's width, and cross-filter on the server until a local extract arrives. Evaluate calculated fields incrementally in a worker. Watch time to visible widgets, warehouse queries per load, cache hit rate, decode time, cross-filter latency, formula recalculation time, and access-check latency.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds widgets that render large results without blocking the main thread, using columnar data and downsampled series.
- **Senior:** Implements cross-filtering that refreshes only the widgets a selection affects.
- **Senior:** Evaluates calculated fields from a dependency graph in a worker.
- **Staff:** Designs the query planner: merging, roll-ups of additive measures, ordering by visibility, and cache keys.
- **Staff:** Defines how row-level access, tenants and embedding fit into every query, cache and extract.
- **Staff:** Sets budgets for time to visible widgets and warehouse cost per dashboard, and alerts on them.
- **Principal:** Decides what runs in the warehouse, at the edge and in the browser, and what each costs per customer.
- **Principal:** Chooses whether to build the query layer and formula engine or adopt them, and owns the migration path.
- **Principal:** Sets the policy for data leaving the warehouse in extracts: who may, how much, and how it is audited.

## Red flags

- Each widget fetching its own data on mount
- A million rows of JSON parsed on the main thread
- Charts drawing every point
- Formulas recalculated in full on every change, on the main thread
- Cache keys without the tenant or the viewer's access scope
- Row-level access applied in the browser

## Follow-ups

1. How would you let builders see the cost of a dashboard before they save it?
2. What changes when a widget needs live data every few seconds?
3. How do scheduled PDF exports render the same dashboard without a browser session?
4. How would you detect a circular reference between calculated fields?
5. How do you keep the URL short when filters and selections are complex?
6. What would you build first with one team for one quarter?
