import { result, section, table } from "../lib/demo-format.js";
import { evaluate, type StoredResponse } from "./http-cache-headers.js";

const stored: StoredResponse = {
  url: "/api/user",
  status: 200,
  headers: {
    "cache-control": "max-age=60",
    etag: '"v1"',
  },
  storedAt: 0,
  body: { id: 1 },
};

const at30 = evaluate({ url: "/api/user" }, stored, 30_000);
const at90 = evaluate({ url: "/api/user" }, stored, 90_000);
const miss = evaluate({ url: "/api/other" }, stored, 10_000);
const noStore = evaluate(
  { url: "/x" },
  {
    url: "/x",
    status: 200,
    headers: { "cache-control": "no-store" },
    storedAt: 0,
  },
  10,
);

section("SIMULATION: max-age=60 response with ETag, requests at t=30s and t=90s");
section("[1/3] Cache decisions");
table(
  ["when", "outcome", "age ms", "network?"],
  [
    ["t=30s same URL", at30.outcome, at30.ageMs, at30.outcome === "HIT" ? 0 : 1],
    ["t=90s same URL + ETag", at90.outcome, at90.ageMs, 1],
    ["wrong URL", miss.outcome, miss.ageMs, 1],
    ["no-store stored", noStore.outcome, noStore.ageMs, 1],
  ],
);
section("[2/3] What changed");
section("  Inside max-age the cache served a HIT with zero network.");
section("  Past max-age the ETag forced REVALIDATE (conditional GET / 304 path).");
section("[3/3] What the numbers mean");
section("  Freshness (max-age) and validation (ETag) are different levers.");
result([
  `t=30s → ${at30.outcome} (network 0); t=90s → ${at90.outcome} (validate with ETag).`,
  "max-age=60: fresh HIT, then REVALIDATE when stale validators exist.",
]);
