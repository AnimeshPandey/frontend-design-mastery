import { fakeClock, settle } from "../lib/clock.js";
import { result, section, table } from "../lib/demo-format.js";
import { createFakeNetwork } from "../lib/fake-network.js";
import { LatestOnlyFetcher } from "./abort-races-and-stale.js";

async function main() {
  const clock = fakeClock(0);
  const net = createFakeNetwork({ clock, latencyMs: 100 });
  const fetcher = new LatestOnlyFetcher(net);

  // Slow early query, then a faster newer one — classic typeahead race.
  const early = fetcher.search("a", 300);
  clock.advance(50);
  const late = fetcher.search("ab", 100);

  await settle(clock, Promise.all([early, late]), 2000);

  const view = fetcher.getView();
  const aborted = net.history().filter((h) => h.aborted).length;
  const completed = net.history().filter((h) => !h.aborted).length;

  // Abort clears in-flight.
  const clock2 = fakeClock(0);
  const net2 = createFakeNetwork({ clock: clock2, latencyMs: 500 });
  const f2 = new LatestOnlyFetcher(net2);
  const pending = f2.search("x");
  expectInFlight(f2.inFlight(), 1);
  f2.abort();
  await settle(clock2, pending, 100);
  const afterAbort = f2.inFlight();

  section("SIMULATION: slow query 'a' (300 ms) then newer 'ab' (100 ms)");
  section("[1/3] Latest-wins view vs network history");
  table(
    ["metric", "value"],
    [
      ["view query", view?.query ?? "(none)"],
      ["requests started", net.history().length],
      ["aborted", aborted],
      ["completed", completed],
      ["inFlight after abort demo", afterAbort],
    ],
  );
  section("[2/3] What changed");
  section("  The early response was aborted/ignored; the UI kept the latest query.");
  section("  abort() dropped local inFlight to 0 without applying stale data.");
  section("[3/3] What the numbers mean");
  section("  Out-of-order fetches corrupt typeahead unless you abort or ignore stale.");
  result([
    `view="${view?.query}"; aborted ${aborted}; inFlight after abort=${afterAbort}.`,
    "LatestOnlyFetcher: stale ignored; abort clears in-flight.",
  ]);
}

function expectInFlight(actual: number, expected: number): void {
  if (actual !== expected) {
    throw new Error(`expected inFlight ${expected}, got ${actual}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
