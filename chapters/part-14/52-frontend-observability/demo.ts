import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { deliverOnPagehide, errorStream, fingerprint, groupBy, pageEvents, weightedSample } from "./frontend-observability.js";

const ERRORS = 1_000;
const errors = errorStream(mulberry32(42), ERRORS);
const byMessage = groupBy(errors, (e) => e.message).size;
const byFrame = groupBy(errors, (e) => e.stack[0]!).size;
const byFingerprint = groupBy(errors, fingerprint);

const SESSIONS = 10_000;
const plain = deliverOnPagehide(mulberry32(7), SESSIONS, "fetch");
const beacon = deliverOnPagehide(mulberry32(7), SESSIONS, "keepalive");

const EVENTS = 100_000;
const SEEDS = 20;
const events = pageEvents(mulberry32(8), EVENTS);
const runs = Array.from({ length: SEEDS }, (_, s) => weightedSample(mulberry32(100 + s), events, 0.1));
const err = (r: { truth: number; estimate: number }) => (100 * (r.estimate - r.truth)) / r.truth;
const rows = runs[0]!.rows.map((r) => ({
  type: r.type,
  truth: r.truth,
  worst: Math.max(...runs.map((run) => Math.abs(err(run.rows.find((x) => x.type === r.type)!)))),
}));

section(`MODEL: ${ERRORS.toLocaleString("en-US")} errors from 3 bugs, ${SESSIONS.toLocaleString("en-US")} page exits, ${EVENTS.toLocaleString("en-US")} analytics events`);
section("[1/3] Grouping errors into issues");
table(
  ["group by", "issues"],
  [
    ["raw message", byMessage],
    ["top stack frame with line and column", byFrame],
    ["fingerprint: normalized message + function names", byFingerprint.size],
  ],
);
section("[2/3] Sending the last batch when the page is hidden");
table(
  ["transport", "lost", "of sessions"],
  [
    ["fetch()", plain.lost, `${((100 * plain.lost) / SESSIONS).toFixed(1)}%`],
    ["sendBeacon / fetch keepalive", beacon.lost, `${((100 * beacon.lost) / SESSIONS).toFixed(1)}%`],
  ],
);
section(`[3/3] Keep 10% of events, weight each kept event by 10, over ${SEEDS} seeds`);
table(
  ["event", "true count", "worst error %"],
  rows.map((r) => [r.type, r.truth, r.worst.toFixed(1)]),
);
const common = Math.max(...rows.filter((r) => r.truth > 10_000).map((r) => r.worst));
const rare = rows.find((r) => r.type === "checkout_error")!;
result([
  `${ERRORS} errors from 3 causes: ${byMessage} groups by message, ${byFingerprint.size} by fingerprint. pagehide: fetch loses ${((100 * plain.lost) / SESSIONS).toFixed(1)}%, beacon ${beacon.lost}.`,
  `10% weighted sample over ${SEEDS} seeds: events over 10,000 within ${common.toFixed(1)}%; the rare checkout_error off by up to ${rare.worst.toFixed(1)}%.`,
]);
