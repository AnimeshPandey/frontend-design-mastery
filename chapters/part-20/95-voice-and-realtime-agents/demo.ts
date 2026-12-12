import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { HISTORIES, PLAYERS, POLICIES, WORDS_PER_SECOND, bargeIn, play, stream, turns, unheardMs } from "./voice-and-realtime-agents.js";

section("MODEL: a voice agent's answers arrive as 20 ms audio packets over a network that is sometimes congested, while the user's mic listens for interruptions");

section("[1/3] 400 spoken sentences: how the client schedules playback");
const packets = stream(mulberry32(95), 400);
const minutes = packets.length / 3000;
const plays = PLAYERS.map((p) => play(packets, p));
table(["player", "glitches per minute", "average delay, send to speaker"], PLAYERS.map((p, i) => [p, (plays[i]!.glitches / minutes).toFixed(1), `${plays[i]!.delay.toFixed(0)} ms`]));

section("[2/3] 1,000 agent turns: the user speaks while the agent is talking");
const ts = turns(mulberry32(950), 1000);
const interrupted = ts.filter((t) => t.sounds.some((s) => s.kind === "interruption"));
const rows = POLICIES.map((p) => {
  let handled = 0;
  const waits: number[] = [];
  let falseStops = 0;
  let falseDucks = 0;
  for (const t of ts) {
    const o = bargeIn(t, p);
    const hit = t.sounds.find((s) => s.kind === "interruption");
    if (o.stop && o.stop.by !== "interruption") falseStops++;
    falseDucks += o.ducks.filter((d) => d.by !== "interruption" && (!o.stop || d.at < o.stop.at)).length;
    if (!hit) continue;
    if (o.stop && o.stop.at <= hit.at) continue;
    if (o.stop?.by === "interruption") handled++;
    waits.push(Math.min(o.stop?.at ?? t.ms, o.ducks.find((d) => d.by === "interruption")?.at ?? Infinity) - hit.at);
  }
  return [p, `${handled} of ${interrupted.length}`, `${(waits.reduce((a, b) => a + b, 0) / waits.length).toFixed(0)} ms`, falseStops, falseDucks];
});
table(["policy", "interruptions handled", "average wait before the agent yields", "false stops", "false ducks"], rows);

section("[3/3] After the stop: what the agent thinks the user heard");
const stops = ts.flatMap((t) => {
  const o = bargeIn(t, POLICIES[3]);
  return o.stop?.by === "interruption" ? [{ t, at: o.stop.at }] : [];
});
const words = (ms: number) => Math.round((ms / 1000) * WORDS_PER_SECOND);
const hist = HISTORIES.map((h) => {
  const ws = stops.map((s) => words(unheardMs(s.t, s.at, h)));
  return [h, (ws.reduce((a, b) => a + b, 0) / ws.length).toFixed(1), Math.max(...ws), ws.filter((w) => w >= 10).length];
});
table(["history after the stop", "unheard words the agent thinks were heard (average)", "most in one turn", "turns with 10 or more"], hist);

result([
  `playing packets as they arrive glitches ${(plays[0]!.glitches / minutes).toFixed(1)} times a minute; a fixed 200 ms buffer glitches ${(plays[2]!.glitches / minutes).toFixed(1)} times but adds delay to every word (${plays[2]!.delay.toFixed(0)} ms); sizing the buffer from recent delays and growing it when a packet is late glitches ${(plays[3]!.glitches / minutes).toFixed(1)} times at ${plays[3]!.delay.toFixed(0)} ms.`,
  `ignoring the mic makes interrupting users wait ${rows[0]![2]} on average; stopping on any sound stops the agent falsely ${rows[1]![3]} times; ducking at 150 ms and stopping at 500 ms with echo cancellation yields in ${rows[3]![2]} with ${rows[3]![3]} false stops.`,
  `after ${stops.length} stops, keeping the response as generated leaves the agent believing the user heard ${hist[0]![1]} words they never heard; truncating to the audio received still leaves ${hist[1]![1]}; truncating to the audio played leaves none.`,
]);
