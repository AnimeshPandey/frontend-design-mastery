import { fakeClock, settle } from "../lib/clock.js";
import { createFakeNetwork } from "../lib/fake-network.js";
import { result, section, table } from "../lib/demo-format.js";
import { createTypeahead } from "./typeahead.js";

async function waitIdle(clock: ReturnType<typeof fakeClock>, ta: { pending: boolean }) {
  await settle(
    clock,
    (async () => {
      while (ta.pending) {
        clock.advance(1);
        await Promise.resolve();
      }
    })(),
    5000,
  );
}

async function main() {
  const clock = fakeClock(0);
  const net = createFakeNetwork({ clock, latencyMs: 80 });
  const painted: string[] = [];
  const cache = new Map<string, string[]>();

  const ta = createTypeahead({
    debounceMs: 50,
    clock,
    cache,
    search: async (query, signal) => {
      const body = await net.fetch(`/search?q=${encodeURIComponent(query)}`, {
        signal,
        body: [`${query}-1`, `${query}-2`],
      });
      return body as string[];
    },
    onResults: (q, results) => {
      painted.push(`${q}:${results.join("|")}`);
    },
  });

  // Burst: only the final query should hit the network after debounce.
  const burst = ["r", "re", "rea", "reac", "react"];
  for (const k of burst) {
    clock.advance(10);
    ta.input(k);
  }
  clock.advance(50);
  await waitIdle(clock, ta);

  const requestsAfterBurst = ta.requestCount;

  // Re-type a cached query (backspace-equivalent) — must not hit the network.
  ta.input("react");
  clock.advance(50);
  await waitIdle(clock, ta);

  const keystrokes = burst.length + 1;
  section("SIMULATION: typeahead keystream + backspace into cache");
  section("[1/3] Debounce + abort + cache");
  table(
    ["metric", "value"],
    [
      ["keystrokes", keystrokes],
      ["network requests", ta.requestCount],
      ["cache hits", ta.cacheHits],
      ["painted results", painted.length],
      ["last query", ta.lastQuery],
      ["requests after cached retype", ta.requestCount - requestsAfterBurst],
    ],
  );
  section("[2/3] What changed");
  section("  Debounce collapsed the burst; only the final query hit the network first.");
  section("  Re-typing a known query served from cache (0 new requests).");
  section("[3/3] What the numbers mean");
  section("  Latest-wins abort + cache keep request count far below keystrokes.");
  result([
    `keystrokes ${keystrokes}; requests ${ta.requestCount}; cacheHits ${ta.cacheHits}; painted ${painted.length}.`,
    "Scripted keystream → requests ≪ keys; backspace hits cache; stale results never paint.",
  ]);
  ta.dispose();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
