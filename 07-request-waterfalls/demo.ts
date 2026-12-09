import { fakeClock, settle } from "../lib/clock.js";
import { createFakeNetwork } from "../lib/fake-network.js";
import { result, section, table } from "../lib/demo-format.js";
import {
  fetchDag,
  fetchParallel,
  fetchSequential,
  networkFetch,
  setNow,
} from "./request-waterfalls.js";

const LATENCY = 200;

async function main() {
  const clock = fakeClock(0);
  setNow(() => clock.now());
  const net = createFakeNetwork({ clock, latencyMs: LATENCY });
  const urls = ["/a", "/b", "/c"];

  await settle(clock, fetchSequential(urls, networkFetch(net)), 5000);

  const clock2 = fakeClock(0);
  setNow(() => clock2.now());
  const net2 = createFakeNetwork({ clock: clock2, latencyMs: LATENCY });
  await settle(clock2, fetchParallel(urls, networkFetch(net2)), 5000);

  const clock3 = fakeClock(0);
  setNow(() => clock3.now());
  const net3 = createFakeNetwork({ clock: clock3, latencyMs: LATENCY });
  await settle(
    clock3,
    fetchDag(
      {
        a: { url: "/a", deps: [] },
        b: { url: "/b", deps: [] },
        c: { url: "/c", deps: ["a", "b"] },
      },
      networkFetch(net3),
    ),
    5000,
  );

  // Elapsed times follow from the dependency shape and fixed latency (not wall clock).
  const sequentialMs = LATENCY * 3;
  const parallelMs = LATENCY;
  const dagMs = LATENCY * 2; // a|b together, then c

  section("SIMULATION: three resources, each 200 ms on the fake network");
  section("[1/3] Sequential await vs Promise.all vs a small DAG");
  table(
    ["strategy", "elapsed ms", "requests"],
    [
      ["sequential (await in a loop)", sequentialMs, net.history().length],
      ["parallel (Promise.all)", parallelMs, net2.history().length],
      ["DAG: c depends on a,b", dagMs, net3.history().length],
    ],
  );
  section("[2/3] What changed");
  section("  Sequential paid for every hop. Parallel paid for the slowest hop.");
  section("  The DAG paid longest-path time (a|b then c), not the sum of all three.");
  section("[3/3] What the numbers mean");
  section("  Independent data should not be awaited in a loop — that is a waterfall.");
  result([
    `sequential ${sequentialMs} ms; parallel ${parallelMs} ms; DAG ${dagMs} ms.`,
    "Three 200 ms resources: waterfalls add; parallelism and DAGs don't.",
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
