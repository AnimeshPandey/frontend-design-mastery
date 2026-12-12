import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DASHBOARD, FILTERING, PLANS, crossFilters, decode, load, mergeExact } from "./dashboard-query-orchestration.js";

section("MODEL: a marketing dashboard with 24 widgets over three datasets (orders, sessions, ads), stored in the order they were created; 8 are above the fold");

section("[1/3] Loading the dashboard: 4 warehouse slots, 80 ms round trip, 400-900 ms per query, averaged over 200 loads");
const loads = PLANS.map((how) => {
  const rs = Array.from({ length: 200 }, (_, i) => load(mulberry32(102 + i), DASHBOARD, how));
  const avg = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  return { how, requests: rs[0]!.requests, visible: avg((r) => r.visibleMs), all: avg((r) => r.allMs), warehouse: avg((r) => r.warehouseMs) };
});
table(
  ["plan", "requests", "visible widgets ready", "all widgets ready", "warehouse time"],
  loads.map((l) => [l.how, l.requests, `${(l.visible / 1000).toFixed(2)} s`, `${(l.all / 1000).toFixed(2)} s`, `${(l.warehouse / 1000).toFixed(1)} s`]),
);

section("[2/3] One result set, as JSON rows or as Apache Arrow record batches");
const sizes = [1_000, 100_000, 1_000_000];
const fmts = ["JSON", "Arrow"] as const;
const kb = (b: number) => (b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${(b / 1000).toFixed(1)} KB`);
const dec = sizes.flatMap((rows) => fmts.map((f) => ({ rows, f, ...decode(rows, f) })));
table(["rows", "format", "over the wire", "time to decode", "memory after decoding"], dec.map((d) => [d.rows, d.f, kb(d.wire), `${d.ms.toFixed(1)} ms`, kb(d.memory)]));

section("[3/3] Cross-filtering: 30 clicks, 5 s apart from opening the dashboard, each refreshing every merged query");
const qs = mergeExact(DASHBOARD);
const cf = FILTERING.map((how) => ({ how, ...crossFilters(mulberry32(1020), qs, 30, how) }));
table(
  ["approach", "downloaded up front", "local engine ready after", "first click answered after", "average time per click", "waiting over 30 clicks", "rows on the device"],
  cf.map((c) => [c.how, kb(c.upfrontBytes), `${(c.readyMs / 1000).toFixed(1)} s`, `${(c.firstMs / 1000).toFixed(2)} s`, `${(c.avgClickMs / 1000).toFixed(2)} s`, `${(c.totalMs / 1000).toFixed(1)} s`, c.rowsShipped]),
);

const big = dec.filter((d) => d.rows === 1_000_000);
result([
  `merging compatible queries cut ${loads[0]!.requests} requests to ${loads[1]!.requests} and all widgets from ${(loads[0]!.all / 1000).toFixed(2)} s to ${(loads[1]!.all / 1000).toFixed(2)} s; running visible widgets first brought them to ${(loads[2]!.visible / 1000).toFixed(2)} s from ${(loads[1]!.visible / 1000).toFixed(2)} s`,
  `a million rows as JSON took ${big[0]!.ms.toFixed(0)} ms to parse and ${kb(big[0]!.memory)} of memory; as Arrow, ${big[1]!.ms.toFixed(0)} ms and ${kb(big[1]!.memory)}`,
  `cross-filtering on the server took ${(cf[0]!.avgClickMs / 1000).toFixed(2)} s a click; a local extract averaged ${(cf[1]!.avgClickMs / 1000).toFixed(2)} s after ${kb(cf[1]!.upfrontBytes)} up front but answered the first click after ${(cf[1]!.firstMs / 1000).toFixed(1)} s; using the server until the extract arrived, ${(cf[2]!.firstMs / 1000).toFixed(1)} s and ${(cf[2]!.avgClickMs / 1000).toFixed(2)} s on average`,
]);
