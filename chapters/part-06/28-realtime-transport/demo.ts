import { fakeClock } from "../../../lib/clock.js";
import { mulberry32 } from "../../../lib/rng.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { TRANSPORTS, createSseClient, createWsClient, feeds, transportRun } from "./realtime-transport.js";

const drops = 20;

// Naive: drop 20 times in 0ms — stacked reconnect timers storm opens.
const clockN = fakeClock(0);
const naive = createWsClient({
  clock: clockN,
  rng: mulberry32(1),
  reconnect: { naive: true, baseMs: 100, maxMs: 2000, jitter: false },
});
naive.connect();
for (let i = 0; i < drops; i++) {
  naive.drop();
}
clockN.advance(0);
clockN.runAll();
const naiveOpens = naive.totalOpens();
const naiveAttempts = naive.reconnectAttempts();

// Backoff+jitter: same drops but spaced; coalesce pending timer.
const clockB = fakeClock(0);
const backed = createWsClient({
  clock: clockB,
  rng: mulberry32(2),
  reconnect: { naive: false, baseMs: 100, maxMs: 2000, jitter: true },
});
backed.connect();
for (let i = 0; i < drops; i++) {
  backed.drop();
  clockB.advance(10);
}
clockB.advance(10_000);
clockB.runAll();
const backedOpens = backed.totalOpens();
const backedAttempts = backed.reconnectAttempts();

const sseClock = fakeClock(0);
const sse = createSseClient({
  clock: sseClock,
  rng: mulberry32(3),
  reconnect: { baseMs: 50, maxMs: 500, jitter: true },
});
sse.connect();
for (let i = 1; i <= 10; i++) sse.push({ id: String(i), data: `e${i}` });
sse.drop();
sseClock.advance(1000);
sse.push({ id: "11", data: "e11" });
sse.push({ id: "12", data: "e12" });
const gap = sse.replayFrom("10");

section("SIMULATION: 30% drop-like storm — naive vs backoff+jitter; SSE replay");
section("[1/3] Reconnect after 20 drops");
table(
  ["client", "attempts", "totalOpens", "activeSockets"],
  [
    ["WS naive", naiveAttempts, naiveOpens, naive.activeSockets()],
    ["WS backoff+jitter", backedAttempts, backedOpens, backed.activeSockets()],
    ["SSE after replay", sse.reconnectAttempts(), sse.totalOpens(), sse.activeSockets()],
  ],
);
section("[2/3] Last-Event-ID gap fill");
section(`  replayed from 10 → ${gap.length} events; applied total ${sse.applied().length}`);
section("[3/3] A notification feed, one hour per user, 1,000 users: five transports");
const HOUR_MS = 3_600_000;
const users = feeds(mulberry32(28), 1000, HOUR_MS);
const ways = TRANSPORTS.map((t) => ({ how: t.how, ...transportRun(users, t, HOUR_MS) }));
table(
  ["transport", "requests per user-hour", "KB per user-hour", "mean delay ms"],
  ways.map((r) => [r.how, String(r.requests), String(r.kb), String(r.delayMs)]),
);
result([
  `naive opens ${naiveOpens}; backoff opens ${backedOpens}; SSE replay ${gap.length}.`,
  "At-most-one active socket; Last-Event-ID fills gaps after drops.",
  `per user-hour: polling every 5 s ${ways[0]!.requests} requests and ${ways[0]!.kb} KB for ${ways[0]!.delayMs} ms of delay; every 30 s ${ways[1]!.delayMs} ms; long polling ${ways[2]!.requests} requests at ${ways[2]!.delayMs} ms; SSE ${ways[3]!.kb} KB and WebSocket ${ways[4]!.kb} KB over one connection.`,
]);
