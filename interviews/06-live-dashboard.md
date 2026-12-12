# Interview 06 · Design a live metrics dashboard

> 45-minute frontend system design mock. Chapters: 05, 07, 08, 09, 17, 20, 25, 27, 28.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Widget count, update rate, devices, sharing, history |
| Estimate | 5 | Series size, update rate, main-thread budget |
| API and client model | 5 | Config, stream, fallback poll, series storage |
| Component tree | 10 | Route, grid, widgets, charts |
| Deep dives | 15 | Config waterfall, vitals, batching, series entities, backpressure |
| Wrap | 5 | Memory, URLs, failure modes |

## Clarifying questions

1. What is on the dashboard? → 12 widgets: line charts, counters and a table.
2. How often does data change? → Every second per widget.
3. Which devices? → A mid-tier laptop, often left open on a wall display.
4. Can a view be shared? → Yes, filters and time range live in the URL.
5. How much history is shown? → The last 60 points per series, with longer ranges on demand.
6. Is data private? → Per-organisation; the stream is authenticated.
7. What if the stream drops? → Reconnect with backoff, fill gaps from the last event id and show a stale badge.
8. Are widgets configurable? → Yes, the layout and widget list come from a config endpoint.
9. Is it accessible? → Charts need a data table alternative and keyboard focus.

## Client-cost estimate

- **Series:** 12 widgets by 60 points is 720 points held at any time, which is tiny if the arrays are bounded.
- **Updates:** 12 widgets at 1 tick per second is 12 chart updates per second, so redrawing the whole dashboard on every tick would waste work.
- **Main thread:** any chart update over 50 ms is a long task; batch paints per frame and move heavy aggregation to a worker.
- **Network:** one multiplexed stream replaces 12 polling loops, which would be 12 requests per second.

## API and client model

- `GET /widgets` returns the layout and each widget's query, loaded in parallel with the first metrics read.
- `GET /metrics?since=` is the HTTP fallback poll and also the gap-fill source after a reconnect.
- The stream pushes `{ id, series, t, v }` events, and the client applies them idempotently by event id.
- Client state: entities for series keyed by id, a bounded ring buffer per series, the last applied event id and the URL state.

## Component tree

```text
DashboardRoute (URL <-> filters and range)
  WidgetGrid
    Widget (lazy chunk, Suspense fallback)
      Chart (reads one series, redraws per frame)
StreamClient (backoff + jitter, Last-Event-ID) -> SeriesStore (ring buffers)
```

## Deep dives

- [07 request waterfalls](../chapters/part-02/07-request-waterfalls/): three 200 ms steps cost 600 ms sequentially, 200 ms in parallel and 400 ms as a DAG, so fetch the config and the first metrics together instead of one after the other.
- [20 web vitals](../chapters/part-04/20-web-vitals/): the hero image is the LCP at 900 ms and a long task lifts INP from 40 ms to 260 ms, so measure the dashboard's own responsiveness while charts update.
- [05 long tasks and yield](../chapters/part-01/05-long-tasks-and-yield/): a 10,000 ms task becomes chunks with a longest span of 8 ms across 1,249 yields, so heavy aggregation is chunked between frames.
- [27 web workers](../chapters/part-06/27-web-workers/): the same parse blocks the main thread for 220 ms locally and 2 ms through a pool, so downsampling long ranges belongs in a worker.
- [09 normalized cache](../chapters/part-02/09-normalized-cache/): 1 updateEntity fans out to 3 lists, so series stored by id update every widget that references them.
- [28 realtime transport](../chapters/part-06/28-realtime-transport/): 20 drops cost 4 opens with backoff against 20 naive, and an SSE replay filled the 2 missed events, so the stream reconnects politely and drops the oldest points when the UI cannot keep up.
- [25 client routing](../chapters/part-06/25-client-routing/): 50 of 50 params parse and 50 scroll restores work, so filters live in the URL and a shared link reproduces the view.

## Accessibility and security

Give every chart a text alternative and a data table view, announce threshold alerts through a polite or assertive live region according to severity, and keep keyboard focus on widgets rather than chart internals. Authenticate the stream with a cookie or short-lived token refreshed before expiry, scope data by organisation on the server, and treat widget titles and labels from config as text.

## Wrap

Bound every array, because an unbounded series is a memory leak on a wall display that never reloads; [19 memory leaks](../chapters/part-04/19-memory-leaks/) is the pattern. Pause rendering when the tab is hidden, show a stale badge when the stream lags, and track render time per tick, dropped points and reconnects.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Throttles chart updates to the frame rate, buffers incoming points and caps memory per series.
- **Senior:** Pauses work in hidden tabs and reconnects with a cursor after a drop.
- **Senior:** Keeps widgets independent so one failing query shows an error card instead of a blank page.
- **Staff:** Defines a widget contract (query, refresh interval, render) so teams add widgets without touching the shell.
- **Staff:** Budgets server load from refresh intervals across all open dashboards, and enforces a minimum interval.
- **Staff:** Plans observability for the dashboard itself: stale-data indicators and alerts on update lag.
- **Principal:** Decides push versus polling per data source by freshness needed and cost at peak.
- **Principal:** Weighs one dashboard platform against each team's own by duplication and flexibility.
- **Principal:** Decides what accuracy is promised to users and records it, since live numbers drive decisions.

## Red flags

- Re-rendering the entire dashboard on every tick
- Unbounded point arrays on a screen that stays open for days
- Twelve polling loops instead of one stream
- A sequential await chain for config, then data, then charts
- No stale indicator when the stream falls behind

## Follow-ups

1. How do you choose between dropping old points and slowing the stream under load?
2. What do you do when widgets have different update rates?
3. How would you render 100 series without 100 canvases?
4. How do you keep time axes correct when the laptop sleeps?
5. How would you let users zoom into a past range?
6. What would you alert on from the dashboard's own telemetry?
