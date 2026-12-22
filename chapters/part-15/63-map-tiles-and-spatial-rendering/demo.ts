import { result, section, table } from "../../../lib/demo-format.js";
import { MAX_REQUESTS, QUEUES, TILE, simulatePan, tilesInView } from "./map-tiles-and-spatial-rendering.js";

const [W, H, Z, FRAMES] = [1024, 768, 12, 1_800];
const zooms = [0, 1, 2, 3, 12, 18];
const configs = [
  { name: "no prefetch, 256-tile cache", ring: 0, capacity: 256 },
  { name: "1-tile prefetch ring, 256-tile cache", ring: 1, capacity: 256 },
  { name: "2-tile prefetch ring, 256-tile cache", ring: 2, capacity: 256 },
  { name: "1-tile prefetch ring, 48-tile cache", ring: 1, capacity: 48 },
];
const pan = { frames: FRAMES, z: Z, w: W, h: H, latency: 6, jitter: 6 };
const runs = configs.map((c) => ({ ...c, r: simulatePan(63, { ...pan, capacity: c.capacity, ring: c.ring }) }));
const queues = QUEUES.map((q) => {
  const o = { ...pan, capacity: 256, ring: q.ring, cancel: q.cancel, nearest: q.nearest };
  return { how: q.how, free: simulatePan(63, o), capped: simulatePan(63, { ...o, slots: MAX_REQUESTS }) };
});

section(`MODEL: a ${W}×${H} map viewport on 256-pixel tiles; a seeded ${FRAMES}-frame drag-and-fling pan at zoom ${Z}, tiles arriving 6–12 frames after request`);
section("[1/3] Tiles needed for the viewport, centred on the map, by zoom");
table(
  ["zoom", "tiles in the world", "tiles in view", "tiles in view, shifted 100 × 50 px"],
  zooms.map((z) => {
    const c = (2 ** z * TILE) / 2;
    return [z, (4 ** z).toLocaleString("en-US"), tilesInView(c, c, W, H, z).length, tilesInView(c + 100, c + 50, W, H, z).length];
  }),
);
section("[2/3] The same pan with and without a prefetch ring");
table(
  ["strategy", "blank tile-frames", "frames with a blank tile", "tile requests", "cache hit ratio"],
  runs.map(({ name, r }) => [name, r.blank, `${r.framesWithBlank} of ${FRAMES}`, r.requests, `${((100 * r.hits) / r.lookups).toFixed(1)}%`]),
);
section(`[3/3] The same pan, 256-tile cache, when only ${MAX_REQUESTS} tile downloads can run at once`);
table(
  ["queue", "blank tile-frames, no limit", `blank tile-frames, ${MAX_REQUESTS} at a time`, `downloads, ${MAX_REQUESTS} at a time`, `cancelled, ${MAX_REQUESTS} at a time`],
  queues.map(({ how, free, capped }) => [how, free.blank, capped.blank, capped.requests, capped.cancelled]),
);
const [none, one, two, small] = runs.map((x) => x.r);
const [fifo, ring, near, , both] = queues.map((x) => x.capped);
result([
  `a 1-tile prefetch ring cuts blank tile-frames from ${none!.blank} to ${one!.blank} (${two!.blank} with 2 rings) for ${one!.requests - none!.requests} more requests.`,
  `LRU hit ratio ${((100 * none!.hits) / none!.lookups).toFixed(1)}% without prefetch, ${((100 * one!.hits) / one!.lookups).toFixed(1)}% with it; a 48-tile cache thrashes: ${small!.requests} requests, ${small!.blank} blank.`,
  `${MAX_REQUESTS} downloads at a time: the ring in request order shows ${ring!.blank} blank tile-frames, against ${fifo!.blank} with no ring; nearest the centre first ${near!.blank}; cancelling as well ${both!.blank} from ${both!.requests} downloads.`,
]);
