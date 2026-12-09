import { fakeClock } from "../lib/clock.js";
import { mulberry32 } from "../lib/rng.js";
import { result, section, table } from "../lib/demo-format.js";
import { createSseClient, createWsClient } from "./realtime-transport.js";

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
section("[3/3] What the numbers mean");
section("  Naive stacks reconnects into an open storm; backoff coalesces; SSE replays gaps.");
result([
  `naive opens ${naiveOpens}; backoff opens ${backedOpens}; SSE replay ${gap.length}.`,
  "At-most-one active socket; Last-Event-ID fills gaps after drops.",
]);
