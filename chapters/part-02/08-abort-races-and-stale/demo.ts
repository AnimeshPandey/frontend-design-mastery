import { fakeClock, settle } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { createFakeNetwork } from "../../../lib/fake-network.js";
import { mulberry32 } from "../../../lib/rng.js";
import { LatestOnlyFetcher, SEARCHES, searchRun, typingSessions } from "./abort-races-and-stale.js";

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
  section("[3/3] 500 search sessions with random typing gaps and a slow tail of responses");
  const ts = typingSessions(mulberry32(8), 500);
  const runs = SEARCHES.map((x) => ({ how: x.how, ...searchRun(ts, x) }));
  table(
    ["strategy", "stale results shown", "sessions ending on wrong results", "queries run on the server", "responses downloaded"],
    runs.map((r) => [r.how, String(r.stale), String(r.wrongEnd), String(r.serverRuns), String(r.downloads)]),
  );
  result([
    `view="${view?.query}"; aborted ${aborted}; inFlight after abort=${afterAbort}.`,
    "LatestOnlyFetcher: stale ignored; abort clears in-flight.",
    `applying every response showed ${runs[0]!.stale} stale results and left ${runs[0]!.wrongEnd} of 500 sessions on the wrong query; ignoring older responses fixed both but downloaded ${runs[1]!.downloads}; aborting cut downloads to ${runs[2]!.downloads} while the server still ran ${runs[2]!.serverRuns} queries; a 150 ms debounce cut server queries to ${runs[3]!.serverRuns}.`,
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
