# 63 · Map Tiles and Spatial Rendering

> Level: L4 · Part 15 · Builds on: 38, 59

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/63-map-tiles-and-spatial-rendering/).
<!-- casebook:end -->

## The problem

A web map cannot download the world: at zoom 18 the world is 68,719,476,736 tiles of 256 × 256 pixels. It downloads only the tiles the viewport covers, about 16 to 20 for a 1024 × 768 view at any zoom past 3, and fetches new ones as people drag. Fetched on demand, every tile that scrolls into view is blank until its request returns. In the demo's seeded 1,800-frame pan, a map that requests tiles only when they become visible shows 3785 blank tile-frames, with at least one blank tile on 806 of 1800 frames, even with a 256-tile cache that answers 89.5% of lookups.

## How it works

![Diagram: viewport, then tile set + ring, then LRU cache](diagram.svg)

Positions here are world pixels at a zoom level: at zoom z the world is 256 × 2^z pixels square, and tile (x, y) covers 256 pixels of it each way (converting longitude and latitude into world pixels is the first challenge). `tilesInView(cx, cy, w, h, z, margin)` lists the tiles covering a viewport centred on a world point, plus `margin` extra rings. It wraps x across the antimeridian, so a view straddling longitude 180 asks for tiles from both edges, stops y at the top and bottom edges of the map (±85.0511° latitude), and never repeats a tile when the view is wider than the world. `createLru(capacity)` holds loaded tiles and evicts the least recently used; `get` counts as a use and `has` does not, so a prefetch check does not keep a tile alive.

`simulatePan(seed, options)` drags the viewport with seeded momentum and occasional reversals, so it revisits places. Each frame it delivers tiles whose requests have finished (6 to 12 frames after the request), looks up every visible tile, and requests the missing ones. With `ring` set it also requests the tiles in that many rings around the view before they are needed. One ring cuts blank tile-frames from 3785 to 567, and two to 207, for 232 and 577 more requests. Prefetch needs cache room: with a 48-tile cache the ring evicts tiles that are about to be needed again, and the same pan makes 1608 requests and still shows 1141 blank tile-frames.

**Six downloads at a time.** The second comparison lets every request run at once. A browser does not: Chrome opens at most [6 connections to one host](https://github.com/chromium/chromium/blob/32a07ddd651236a4c4e7cf20da0c3acd74fdcd68/net/socket/client_socket_pool_manager.cc#L46-L58) by default, while HTTP/2 carries many requests on one connection and [RFC 9113](https://www.rfc-editor.org/rfc/rfc9113.html#section-6.5.2) recommends a server allow at least 100 at once. `loadTiles(path, options, network)` runs the same pan with `slots: 6`, the model's stand-in for an HTTP/1.1 tile host or a link too slow for more: missing tiles wait in a queue, and each download still takes 6 to 12 frames once it starts. With no limit the queue order hardly matters, 554 to 575 blank tile-frames for every ring option. With 6 at a time, the ring in request order shows 4869 blank tile-frames, more than the 4614 with no ring at all, because tiles requested earlier, many of them already left behind, hold the slots while the visible ones wait at the back. Downloading the tiles nearest the centre first, the order in which [Leaflet adds each batch of new tiles](https://github.com/Leaflet/Leaflet/blob/v1.9.4/src/layer/tile/GridLayer.js#L695-L698), cuts that to 2118. Cancelling tiles that leave the ring, as [Leaflet does when it removes a tile](https://github.com/Leaflet/Leaflet/blob/v1.9.4/src/layer/tile/TileLayer.js#L264-L272), gets 3106 on its own and 2065 with nearest-first, from the fewest downloads, 660.

## The code

- [`TILE`, `Tile`, `tileKey`, `tilesInView`](map-tiles-and-spatial-rendering.ts)
- [`createLru`](map-tiles-and-spatial-rendering.ts)
- [`simulatePan`, `PanOptions`, `PanResult`](map-tiles-and-spatial-rendering.ts)
- [`panPath`, `loadTiles`, `QUEUES`, `MAX_REQUESTS`](map-tiles-and-spatial-rendering.ts)

## Run it

```bash
npx tsx chapters/part-15/63-map-tiles-and-spatial-rendering/demo.ts
npx vitest run 63-map-tiles-and-spatial-rendering
```

<!-- demo-output:start -->
```text
MODEL: a 1024×768 map viewport on 256-pixel tiles; a seeded 1800-frame drag-and-fling pan at zoom 12, tiles arriving 6–12 frames after request
[1/3] Tiles needed for the viewport, centred on the map, by zoom
zoom  tiles in the world  tiles in view  tiles in view, shifted 100 × 50 px
----  ------------------  -------------  ----------------------------------
0     1                   1              1
1     4                   4              4
2     16                  16             16
3     64                  16             20
12    16,777,216          16             20
18    68,719,476,736      16             20
[2/3] The same pan with and without a prefetch ring
strategy                              blank tile-frames  frames with a blank tile  tile requests  cache hit ratio
------------------------------------  -----------------  ------------------------  -------------  ---------------
no prefetch, 256-tile cache           3785               806 of 1800               466            89.5%
1-tile prefetch ring, 256-tile cache  567                173 of 1800               698            98.4%
2-tile prefetch ring, 256-tile cache  207                22 of 1800                1043           99.4%
1-tile prefetch ring, 48-tile cache   1141               432 of 1800               1608           96.8%
[3/3] The same pan, 256-tile cache, when only 6 tile downloads can run at once
queue                                          blank tile-frames, no limit  blank tile-frames, 6 at a time  downloads, 6 at a time  cancelled, 6 at a time
---------------------------------------------  ---------------------------  ------------------------------  ----------------------  ----------------------
no prefetch, in request order                  3785                         4614                            466                     0
1-tile ring, in request order                  567                          4869                            681                     0
1-tile ring, nearest the centre first          575                          2118                            688                     0
1-tile ring, cancel tiles that leave the ring  560                          3106                            680                     217
1-tile ring, cancel, nearest the centre first  554                          2065                            660                     237

RESULT: a 1-tile prefetch ring cuts blank tile-frames from 3785 to 567 (207 with 2 rings) for 232 more requests.
        LRU hit ratio 89.5% without prefetch, 98.4% with it; a 48-tile cache thrashes: 1608 requests, 1141 blank.
        6 downloads at a time: the ring in request order shows 4869 blank tile-frames, against 4614 with no ring; nearest the centre first 2118; cancelling as well 2065 from 660 downloads.
```
<!-- demo-output:end -->

## Trade-offs

Prefetching trades bandwidth and tile-server load for fewer blank tiles: one ring cost 50% more requests here, two rings more than double. Prefetch in the direction of motion instead of a full ring gets most of the benefit for less. A cache must hold the view plus the ring with room to spare, or prefetching re-downloads tiles it has just evicted. Showing an already loaded parent tile scaled up while a child loads hides blanks without any extra requests, at the price of a blurry moment. Raster tiles are simple and cache well on CDNs but are fixed to one style and pixel density; vector tiles are smaller, restyle on the client and rotate smoothly, but need a client-side renderer, usually WebGL, and client-side label placement. Public tile servers have usage policies; OpenStreetMap's treats fetching any tile a user is not viewing as bulk downloading and blocks it without notice.

When downloads are capped, the order of the queue matters more than the size of the ring. Fetch the visible tiles first, nearest the centre, then the ring, and drop requests for tiles that have scrolled away, so a prefetch never waits in front of a tile someone is looking at; done in request order, the ring here did worse than no ring. Over HTTP/2 the 6-connection cap no longer limits how many tiles download at once, but a slow phone link still does, so keep the ordering either way.

**Model limits:** one zoom level during the pan, no zoom animation, no parent-tile fallback, fixed tile latency with jitter, and no rendering cost. Blank tile-frames count tiles, not pixels: a tile half off screen counts the same as one in the middle. The second comparison runs every request at once and never cancels one, as real maps do for tiles that have scrolled away. The third caps downloads at 6 but gives each the same 6 to 12 frames however many run together, so there is no shared bandwidth; a cancelled download costs nothing and frees its slot at once, and the distance sort ignores wrapping at the antimeridian.

## How it's done in production

- [OpenStreetMap wiki: slippy map tilenames](https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames): the z/x/y scheme and the longitude/latitude conversion
- [EPSG:3857](https://epsg.io/3857): the Web Mercator projection definition
- [Google Maps: map and tile coordinates](https://developers.google.com/maps/documentation/javascript/coordinates): world, pixel and tile coordinates explained
- [OGC Two Dimensional Tile Matrix Set](https://www.ogc.org/standards/tms/): the standard for tile grids beyond Web Mercator
- [Mapbox vector tile specification](https://github.com/mapbox/vector-tile-spec) and [vector tile standards](https://docs.mapbox.com/data/tilesets/guides/vector-tiles-standards/): how vector tiles encode geometry
- [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) and [Leaflet reference](https://leafletjs.com/reference.html): open-source renderers for vector and raster tiles
- [PMTiles](https://docs.protomaps.com/pmtiles/): a single-file tile archive served with HTTP range requests
- [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/): the ban on bulk downloading and prefetching from OpenStreetMap's tile servers

## Interview angle

1. How does a web map decide what to download? *Hint:* Convert the viewport to tile coordinates at the current zoom and fetch only those tiles, about 16 to 20 for a 1024 × 768 view at any zoom past 3. *Follow-up:* What changes at the antimeridian?
2. Why do tiles appear blank while panning, and how do you reduce it? *Hint:* Tiles fetched only when visible arrive late; prefetching a ring around the viewport cut blank tile-frames from 3785 to 567 in the demo. *Follow-up:* What does that cost the tile server?
3. How big should the tile cache be? *Hint:* Large enough for the view plus the prefetch ring plus recently visited tiles; a 48-tile cache with a ring made 1608 requests and still showed 1141 blank tile-frames. *Follow-up:* Memory or HTTP cache?
4. How do you hide a tile that has not loaded yet? *Hint:* Draw an already loaded parent tile scaled up or keep the previous zoom's tiles until children arrive. *Follow-up:* How many ancestor levels would you keep?
5. When would you choose vector tiles over raster tiles? *Hint:* Raster is simple and CDN-friendly; vector is smaller, restyles on the client and handles rotation and high-density screens, but needs a client-side renderer, usually WebGL, and label placement. *Follow-up:* Where does each fail on a low-end phone?
6. How do you place labels without overlap? *Hint:* Sort by priority and keep a label only if its box does not collide with one already placed, using a spatial grid to keep checks local (the second challenge). *Follow-up:* How do you keep labels from flickering while panning?
7. Why can a prefetch ring make panning worse when tiles come from one HTTP/1.1 host? *Hint:* Chrome opens at most 6 connections per host; with 6 downloads at a time the ring in request order showed 4869 blank tile-frames against 4614 with no ring, because tiles the view had left held the slots. *Follow-up:* What changes when the tile CDN serves HTTP/2?
8. In what order should a map download the tiles it is missing, and when should it cancel one? *Hint:* Nearest the centre first cut the capped pan to 2118 blank tile-frames; cancelling tiles that leave the ring as well gave 2065 from 660 downloads, the fewest. *Follow-up:* Why can cancelling cost extra downloads when the pan reverses?

## Red flags

- Downloading features for the whole region instead of tiles for the view
- No cache, or a cache smaller than the view plus its prefetch ring
- Prefetching against a public tile server whose policy forbids it
- Ignoring the antimeridian and the Mercator latitude limit
- Placing labels without collision checks
- Blank tiles while zooming with no parent-tile fallback

## Challenges

1. **`lonLatToWorld`, `worldToLonLat`, `lonLatToTile`**: the Web Mercator conversion between longitude/latitude and world pixels at a zoom, clamping latitude to ±85.0511°, and the tile containing a point.
2. **`placeLabels`**: keep the highest-priority labels (ties by id) whose boxes do not overlap a label already kept, with boxes that only touch counting as no overlap, and return the kept ids in ascending order; the test checks 1,500 labels for overlaps and for labels dropped without cause.

```bash
npx vitest run --config vitest.challenges.config.ts 63-map-tiles-and-spatial-rendering
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-15/63-map-tiles-and-spatial-rendering).

## Go further

- [Chapter 38](../../part-11/38-canvas-virtual-grid/) (canvas virtual grid): drawing only the visible cells of a huge grid
- [Chapter 59](../59-scene-graph-and-canvas-editor/) (scene graph and canvas editor): spatial indexes and dirty-rectangle redraws
- [Chapter 61](../61-timeseries-downsampling-and-charts/) (time-series downsampling): precomputed levels, like a tile pyramid for one dimension
- [OpenStreetMap wiki: slippy map tilenames](https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames): worked conversions in many languages
