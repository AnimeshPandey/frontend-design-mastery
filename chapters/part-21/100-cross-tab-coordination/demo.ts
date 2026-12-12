import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { FAILOVERS, STRATEGIES, connections, gap, losses, signOuts, sounds } from "./cross-tab-coordination.js";

section("MODEL: one person with 8 tabs of the same app open, each wanting live updates, notifications and a fresh access token");

section("[1/3] Eight tabs: server-sent event streams over HTTP/1.1, 1,000 messages, and 30 days of 15-minute access tokens with rotating refresh tokens");
const rows = STRATEGIES.map((how, i) => {
  const c = connections(8, how);
  return { how, ...c, sounds: sounds(mulberry32(100 + i), 8, 1000, how) / 1000, out: signOuts(mulberry32(1000 + i), 8, 30, how) };
});
table(
  ["strategy", "realtime streams", "tabs with no stream", "HTTP/1.1 connections left for fetches", "sounds per message", "sign-outs from refresh races"],
  rows.map((r) => [r.how, r.streams, r.stalled, r.forFetches, r.sounds.toFixed(2), r.out]),
);

section("[2/3] The leader tab goes away: 500 times over a month, 85% closed and 15% frozen for 1-60 minutes");
const ls = losses(mulberry32(1001), 500);
const fo = FAILOVERS.map((how) => {
  const closes = ls.filter((l) => l.kind === "close").map((l) => gap(l, how));
  const freezes = ls.filter((l) => l.kind === "freeze").map((l) => gap(l, how));
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const all = [...closes, ...freezes];
  return { how, close: avg(closes), freeze: avg(freezes), worst: Math.max(...all), delayed: all.reduce((n, g) => n + Math.floor(g / 10_000), 0) };
});
const dur = (ms: number) => (ms >= 60_000 ? `${(ms / 60_000).toFixed(1)} min` : `${(ms / 1000).toFixed(1)} s`);
table(
  ["failover", "updates stop after a close", "updates stop after a freeze", "longest gap", "updates delayed (one every 10 s)"],
  fo.map((f) => [f.how, dur(f.close), dur(f.freeze), dur(f.worst), f.delayed]),
);

section("[3/3] How the count of tabs changes things without coordination");
const scale = [1, 2, 4, 6, 8, 12].map((tabs) => ({ tabs, c: connections(tabs, STRATEGIES[0]), out: signOuts(mulberry32(1000), tabs, 30, STRATEGIES[0]) }));
table(["tabs", "realtime streams", "tabs with no stream", "connections left for fetches", "sign-outs in 30 days"], scale.map((s) => [s.tabs, s.c.streams, s.c.stalled, s.c.forFetches, s.out]));

result([
  `8 uncoordinated tabs open 8 streams, so on HTTP/1.1 ${rows[0]!.stalled} tabs get none and fetches get ${rows[0]!.forFetches} of 6 connections; a leader tab or a SharedWorker uses 1 and plays 1 sound per message instead of 8`,
  `BroadcastChannel alone still played ${rows[1]!.sounds.toFixed(2)} sounds per message, because tabs hear each other a few milliseconds late`,
  `rotating refresh tokens signed the person out ${rows[0]!.out} times in 30 days with no coordination and ${rows[1]!.out} with BroadcastChannel; refreshing under a lock, never`,
  `a frozen leader that keeps its lock stops updates for ${dur(fo[0]!.freeze)} on average; stealing the lock after missed heartbeats, ${dur(fo[1]!.freeze)}; a SharedWorker, 0`,
]);
