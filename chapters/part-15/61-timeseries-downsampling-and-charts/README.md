# 61 · Time-Series Downsampling and Charts

> Level: L4 · Part 15 · Builds on: 11, 27, 38

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/61-timeseries-downsampling-and-charts/).
<!-- casebook:end -->

## The problem

A monitoring dashboard or trading chart asks for twelve days of per-second data and gets about a million points, but the chart is about 2,000 pixels wide. Drawing every point costs a million path segments per frame and buries the main thread, so the chart must drop points first. Dropping them naively hides exactly what people look at a chart to find: taking every 500th point of the demo's 1,000,000-point series keeps 1 of its 20 one-point spikes and shows only 59.3% of the data's value range. Across 20 more series, stride sampling keeps 5 of 400 spikes. The chart looks calm while the incident it was meant to show is gone.

## How it works

![Diagram: 1,000,000 points, then downsampler, then 2,000 drawn points](diagram.svg)

Every `Downsampler` takes the values (a `Float64Array`, indexed by time) and a target point count and returns the indexes to draw. `stride` takes evenly spaced indexes. `minMax` splits the series into `target / 2` buckets and keeps each bucket's minimum and maximum in the order they occur, so no extreme is ever lost; it is the idea behind M4 aggregation, which the time-series database Apache IoTDB ships as a built-in function. `lttb`, Largest-Triangle-Three-Buckets, keeps the first and last points and, for each bucket in between, the point that forms the largest triangle with the previously kept point and the average of the next bucket: the point that most changes the line's shape. Both keep 20 of 20 spikes and 100.0% of the value range, and the chart draws 2,000 points instead of 1,000,000.

`makeSeries` builds a noisy random walk with spikes spread so that no two share a bucket; `spikesKept` and `rangeKept` score a result. All three downsamplers take time linear in the number of points, so they can run in a worker (chapter 27) before the points reach the main thread.

**Pixels.** The third comparison asks what the reader actually sees. `pixelError` draws the same 1,000,000-point series as a one-pixel line on a 2,000 × 400 chart (`rasterize`: points snap to whole pixels, segments are Bresenham lines, no anti-aliasing) and counts the pixels that differ from drawing every point; the full line lights 20,618 pixels. At one point per pixel column, stride got 74.6% of them wrong and LTTB 44.3%. Min and max per column, 4,000 points, got 5.6% wrong, nearly all of it extra pixels, because it joins one column's extreme to the next column's instead of the last point of one column to the first of the next. LTTB with 8,000 points still got 12.6% wrong, because it picks points by triangle area, not by each column's extremes. `m4` keeps each column's first, minimum, maximum and last point, 7,928 points here, and got 0 pixels wrong: the [M4 paper](https://www.vldb.org/pvldb/vol7/p797-jugel.pdf) proves those four points per column give an error-free two-colour line chart.

## The code

- [`Downsampler`, `stride`, `minMax`, `lttb`](timeseries-downsampling-and-charts.ts)
- [`makeSeries`, `spikesKept`, `rangeKept`](timeseries-downsampling-and-charts.ts)
- [`m4`, `rasterize`, `pixelError`](timeseries-downsampling-and-charts.ts)

## Run it

```bash
npx tsx chapters/part-15/61-timeseries-downsampling-and-charts/demo.ts
npx vitest run 61-timeseries-downsampling-and-charts
```

<!-- demo-output:start -->
```text
MODEL: a 1,000,000-point random walk with 20 one-point spikes, drawn as 2,000 points
[1/3] One series
method                                 points drawn  spikes kept  value range kept
-------------------------------------  ------------  -----------  ----------------
every k-th point (stride)              2,000         1 of 20      59.3%
min and max per bucket                 2,000         20 of 20     100.0%
largest triangle three buckets (LTTB)  2,000         20 of 20     100.0%
[2/3] 20 more series of 200,000 points: spikes kept out of 400
method                                 spikes kept
-------------------------------------  -----------
every k-th point (stride)              5 of 400
min and max per bucket                 400 of 400
largest triangle three buckets (LTTB)  400 of 400
[3/3] The same series as a one-pixel line on a 2,000 × 400 chart: pixels that differ from drawing every point (20,618 line pixels)
method                                          points drawn  line pixels missing  extra pixels  pixels wrong
----------------------------------------------  ------------  -------------------  ------------  ------------
stride, 1 point per column                      2,000         15,270               121           74.6%
LTTB, 1 point per column                        2,000         7,728                1,407         44.3%
min and max, 2 per column                       4,000         2                    1,152         5.6%
LTTB, 4 per column                              8,000         2,041                550           12.6%
M4 (first, min, max, last), up to 4 per column  7,928         0                    0             0.0%

RESULT: 1,000,000 points to 2,000: LTTB keeps 20 of 20 spikes, stride sampling 1.
        the chart draws 2,000 points instead of 1,000,000; across 20 more series stride keeps 5 of 400 spikes, LTTB 400.
        on a 2,000 × 400 chart: stride gets 74.6% of the line's pixels wrong, LTTB 44.3%, min/max 5.6%, LTTB with 8,000 points 12.6%, M4 with 7,928 points 0%.
```
<!-- demo-output:end -->

## Trade-offs

Stride sampling is the cheapest and keeps points evenly spaced in time, which is fine for smooth data and wrong for anything with spikes. Min/max per bucket never loses an extreme and is easy to compute incrementally or in a database query, but it draws two points per bucket and can make noisy data look like a solid band. LTTB keeps the visual shape with one point per bucket and is built into charting libraries such as ECharts and Chart.js (Chart.js defaults to min/max), but it is a heuristic: it can miss a second spike in the same bucket, and it cannot be computed bucket by bucket from pre-aggregated data, because each choice depends on the previous one. Downsampling in the browser still means shipping all the raw points; for large ranges, aggregate on the server or keep precomputed levels (the second challenge) and send only what the current zoom needs. Whatever the method, a chart that has dropped data should never be the source for exported numbers.

When the chart's pixel width is known, the pixel numbers point to M4: at most four points per column, about 8,000 for a 2,000-pixel chart however long the series, and the same line as the raw data. Min/max halves the payload for a few percent of stray pixels. LTTB suits a budget below one point per column, or points that feed markers and tooltips rather than an exact line; more points did not make it exact. Every column-based result belongs to one width, so a resize or a zoom needs a new set.

**Model limits:** evenly spaced timestamps with no gaps, one series, spikes that are single points far apart, and point counts rather than real rendering time. Real data has missing intervals that must break the line rather than be joined, and several series sharing an axis. The pixel comparison snaps points to whole pixels, draws an aliased one-pixel line and keeps the full data's y-axis; real canvases anti-alias and draw wider lines at fractional positions, and the chart size is the model's choice.

## How it's done in production

- Sveinn Steinarsson, [flot-downsample](https://github.com/sveinn-steinarsson/flot-downsample): the reference LTTB implementation from the thesis that introduced it
- Jugel et al., [M4: a visualization-oriented time series data aggregation](https://www.vldb.org/pvldb/vol7/p797-jugel.pdf): min, max, first and last per pixel column, and why it is lossless for line charts
- [Prometheus HTTP API: range queries](https://prometheus.io/docs/prometheus/latest/querying/api/#range-queries): the server evaluates the query once per `step`, so a pixel-wide step returns one point per pixel; a plain metric gives its latest sample at each step, so spikes between steps need `max_over_time`
- [Apache ECharts options](https://echarts.apache.org/en/option.html#series-line.sampling): the line series `sampling` option, off by default, offers `lttb`, `average`, `min`, `max`, `minmax` and `sum`
- [uPlot](https://github.com/leeoniya/uPlot): a small, fast canvas chart designed for very large time series
- [MDN: optimizing canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas) and [MDN: using web workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers): drawing fewer, larger paths and moving the downsampling off the main thread

## Interview angle

1. A chart must show a million points in a 2,000-pixel-wide panel. How many points should reach the browser? *Hint:* At most four per pixel column: M4 sent 7,928 points and drew the same pixels as all 1,000,000, while stride's 2,000 got 74.6% of the line wrong. *Follow-up:* Where should that happen: database, server, worker or main thread?
2. Why is taking every k-th point dangerous? *Hint:* It drops short spikes: stride sampling kept 1 of 20 spikes in the demo and 5 of 400 across 20 more series. *Follow-up:* When is it acceptable?
3. How does LTTB decide which point to keep? *Hint:* For each bucket, the point forming the largest triangle with the previously kept point and the next bucket's average, so the shape is kept with one point per bucket. *Follow-up:* What can it still miss?
4. Why does M4 keep each column's first and last point as well as its min and max? *Hint:* Min/max alone joins one column's extreme to the next one's and drew 1,152 extra pixels (5.6% wrong); M4's first and last points made it 0 of 20,618. *Follow-up:* What does that guarantee depend on?
5. How would you make zooming into a week of per-second data fast? *Hint:* Precompute min/max at several resolutions and read the coarsest level that still gives one value per pixel. *Follow-up:* How much extra storage does that cost?
6. How do you handle gaps in the data? *Hint:* Break the line at gaps rather than joining across them, and never let a downsampler bridge a gap. *Follow-up:* How do you tell a gap from a slow sensor?
7. How do you keep a live chart smooth while data streams in? *Hint:* Decimate incrementally as values arrive (the first challenge) and redraw only the newest part of the path. *Follow-up:* How do you rescale the y-axis without jumpiness?
8. Canvas or SVG for a time-series chart? *Hint:* SVG creates DOM nodes per point or a huge path attribute; canvas draws one path, and the ECharts handbook recommends canvas beyond about 1,000 data items. *Follow-up:* How do you add hover tooltips on canvas?

## Red flags

- Rendering every raw point and blaming the chart library
- Stride sampling metrics where spikes are the point
- Joining a line across missing data
- Downsampling on the main thread on every frame
- Exporting numbers from the downsampled series
- Shipping a week of raw points to show one screen of chart

## Challenges

1. **`createStreamingMinMax`**: the min/max downsampler as a stream: `push(y)` one value at a time, `take()` returns the indexes ready so far, and `flush()` closes a partial last bucket; its output must equal `minMax` on the same data.
2. **`createPyramid`**: precompute min/max levels, each half the size of the one below, so `range(from, to)` answers min and max over any index range by reading at most 34 cells for 100,000 points, and `columns(from, to, width)` returns one min/max per pixel column.

```bash
npx vitest run --config vitest.challenges.config.ts 61-timeseries-downsampling-and-charts
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/61-timeseries-downsampling-and-charts).

## Go further

- [Chapter 11](../../part-03/11-virtualized-list/) (virtualized list): rendering only what is visible, applied to rows
- [Chapter 27](../../part-06/27-web-workers/) (web workers): moving the downsampling off the main thread
- [Chapter 38](../../part-11/38-canvas-virtual-grid/) (canvas virtual grid): drawing large data sets on canvas
- [Chapter 60](../60-adaptive-bitrate-and-media-pipeline/) (adaptive bitrate): another pipeline that trades fidelity for throughput
- Jugel et al., [M4](https://www.vldb.org/pvldb/vol7/p797-jugel.pdf): the formal argument for pixel-aware aggregation
