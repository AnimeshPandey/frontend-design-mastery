import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { backoffDelay, createClock, mapInBatches, mapLimit } from "./concurrency-limits-and-retries.js";

const DURATIONS = [40, 10, 10, 10, 40, 10, 10, 10];

async function measure(run: typeof mapLimit, limit: number): Promise<[number, number]> {
  const clock = createClock();
  let active = 0;
  let peak = 0;
  let end = 0;
  const done = run(DURATIONS, limit, async (ms) => {
    peak = Math.max(peak, ++active);
    await clock.sleep(ms);
    active--;
  }).then(() => (end = clock.now()));
  await clock.run();
  await done;
  return [peak, end];
}

section("MODEL: eight requests, two of them slow, then 100 clients that failed together");

section("[1/2] At most how many at once, and when the last one finishes (ms)");
const ALL = await measure(mapLimit, DURATIONS.length);
const BATCH = await measure(mapInBatches, 4);
const POOL = await measure(mapLimit, 4);
table(
  ["strategy", "in flight", "done at"],
  [
    ["all at once", ...ALL],
    ["batches of 4", ...BATCH],
    ["pool of 4", ...POOL],
  ],
);

/** Cut time into 100 ms slices and count the retries in the busiest one. */
function busiest(delays: number[]): number {
  const buckets = new Map<number, number>();
  for (const delay of delays) {
    const bucket = Math.floor(delay / 100);
    buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
  }
  return Math.max(...buckets.values());
}

section("[2/2] First retry of 100 clients, base wait 1,000 ms");
const rng = mulberry32(42);
const fixed = busiest(Array.from({ length: 100 }, () => 1000));
const jitter = busiest(Array.from({ length: 100 }, () => backoffDelay(0, { base: 1000, cap: 30_000, random: () => rng.next() })));
table(
  ["wait before retrying", "most retries in one 100 ms slice"],
  [
    ["exactly the backoff", fixed],
    ["random, up to the backoff", jitter],
  ],
);

result([
  `at a limit of 4 the pool finished at ${POOL[1]} ms and fixed batches at ${BATCH[1]} ms.`,
  `jitter cut the busiest retry window from ${fixed} requests to ${jitter}.`,
]);
