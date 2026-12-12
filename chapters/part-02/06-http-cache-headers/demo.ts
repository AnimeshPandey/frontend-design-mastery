import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { POLICIES, deployDay, evaluate, views, type StoredResponse } from "./http-cache-headers.js";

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
section("[3/3] A day with deploys at 06:00, 12:00 and 18:00: 1,000 people, 10 routes, an app shell and route bundles");
const vs = views(mulberry32(6), 1_000, 24);
const day = POLICIES.map((p) => ({ how: p.how, ...deployDay(vs, p) }));
table(
  ["headers", "requests per view", "MB transferred", "views of an old release", "views mixing two releases"],
  day.map((r) => [r.how, String(r.perView), String(r.mb), String(r.outdated), String(r.mixed)]),
);
result([
  `t=30s → ${at30.outcome} (network 0); t=90s → ${at90.outcome} (validate with ETag).`,
  "max-age=60: fresh HIT, then REVALIDATE when stale validators exist.",
  `over ${day[0]!.views} views: max-age=1 hour on unhashed files gave ${day[0]!.outdated} views of an old release and ${day[0]!.mixed} mixing two; no-cache everywhere ${day[1]!.perView} requests per view; hashed immutable assets with no-cache HTML ${day[2]!.perView} and ${day[2]!.mb} MB with none stale; HTML max-age=10 minutes ${day[3]!.outdated} old views.`,
]);
