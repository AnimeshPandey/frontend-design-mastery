import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CACHE_POLICIES, cacheRun, createSpaNavigator, zipfKeys } from "./memory-leaks.js";

const CYCLES = 50;

const leaky = createSpaNavigator();
for (let i = 0; i < CYCLES; i++) {
  leaky.navigate(`page-${i}`, {
    onMount({ addListener }) {
      addListener("window", "resize", () => {});
      addListener("document", "scroll", () => {});
    },
    // no onUnmount — classic SPA leak
  });
}

const clean = createSpaNavigator();
for (let i = 0; i < CYCLES; i++) {
  const removals: Array<() => void> = [];
  clean.navigate(`page-${i}`, {
    onMount({ addListener }) {
      // wrap to capture remove — model tracks via onUnmount calling stored cleanups
      addListener("window", "resize", () => {});
      addListener("document", "scroll", () => {});
      void removals;
    },
    onUnmount() {
      // signals the navigator to run listener cleanups
    },
  });
}

section("SIMULATION: 50 SPA mount/unmount cycles");
section("[1/3] Listeners retained with vs without cleanup");
table(
  ["strategy", "cycles", "listeners", "retained nodes"],
  [
    ["no cleanup", CYCLES, leaky.listenerCount, leaky.retainedNodes],
    ["with onUnmount cleanup", CYCLES, clean.listenerCount, clean.retainedNodes],
  ],
);
section("[2/3] What changed");
section("  Leaky navigations stacked resize+scroll listeners every visit.");
section("  Cleanup tore listeners down on leave — count stayed flat.");
section("[3/3] A dashboard tab left open 8 hours: 14,400 opens of 5,000 items, 10 to 200 KB each");
const rng = mulberry32(19);
const sizesKb = Array.from({ length: 5_000 }, () => 10 + Math.floor(rng.next() * 191));
const opens = zipfKeys(rng, 14_400, 5_000);
const mb = (kb: number) => String(Math.round(kb / 100) / 10);
const caches = CACHE_POLICIES.map((c) => ({ how: c.how, ...cacheRun(opens, sizesKb, 2, c) }));
table(
  ["cache", "hit rate %", "MB held at the end", "peak MB"],
  caches.map((r) => [r.how, String(r.hitPct), mb(r.endKb), mb(r.peakKb)]),
);
result([
  `no cleanup listeners=${leaky.listenerCount}; with cleanup listeners=${clean.listenerCount}.`,
  "50 mount/unmount cycles: without cleanup retained listeners ≥ 50; with cleanup → flat.",
  `8 hours: an unbounded cache hit ${caches[0]!.hitPct}% and held ${mb(caches[0]!.endKb)} MB; LRU of 1,000 entries ${caches[2]!.hitPct}% in ${mb(caches[2]!.peakKb)} MB; LRU of 200 entries ${caches[1]!.hitPct}% in ${mb(caches[1]!.peakKb)} MB; LRU of 20 MB ${caches[3]!.hitPct}%; a 10-minute TTL ${caches[4]!.hitPct}% with a peak of ${mb(caches[4]!.peakKb)} MB.`,
]);
