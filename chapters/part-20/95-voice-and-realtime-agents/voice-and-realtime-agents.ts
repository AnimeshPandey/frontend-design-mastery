import type { Rng } from "../../../lib/rng.js";

export const FRAME = 20;
export const BASE = 40;
export type Packet = { seq: number; sentence: number; sent: number; arrived: number };

export function stream(rng: Rng, sentences: number): Packet[] {
  const out: Packet[] = [];
  let t = 0;
  let seq = 0;
  let congested = false;
  for (let s = 0; s < sentences; s++) {
    congested = congested ? rng.next() > 0.25 : rng.next() < 0.05;
    for (let i = 0, n = rng.int(100, 300); i < n; i++, seq++, t += FRAME) {
      const jitter = congested ? rng.int(0, 150) : rng.next() < 0.9 ? rng.int(0, 15) : rng.int(15, 60);
      out.push({ seq, sentence: s, sent: t, arrived: t + BASE + jitter });
    }
    t += rng.int(300, 700);
  }
  return out;
}

export const PLAYERS = ["play on arrival", "fixed 60 ms buffer", "fixed 200 ms buffer", "adaptive: 97th percentile of recent delay, grow when late"] as const;

export function target(history: Packet[]): number {
  if (history.length < 50) return 60;
  const transit = history.map((p) => p.arrived - p.sent);
  const low = Math.min(...transit);
  const rel = transit.map((x) => x - low).sort((a, b) => a - b);
  return Math.max(FRAME, Math.ceil(rel[Math.floor(0.97 * (rel.length - 1))]! / FRAME) * FRAME);
}

export function play(ps: Packet[], player: (typeof PLAYERS)[number]): { glitches: number; delay: number } {
  const groups: Packet[][] = [];
  for (const p of ps) (groups[p.sentence] ??= []).push(p);
  let glitches = 0;
  let delay = 0;
  let end = -Infinity;
  const seen: Packet[] = [];
  for (const sp of groups) {
    const first = Math.min(...sp.map((p) => p.arrived));
    const buffer = [0, 60, 200, target(seen.slice(-300))][PLAYERS.indexOf(player)]!;
    let head = Math.max(first + buffer, end);
    const waits = player === PLAYERS[0] || player === PLAYERS[3];
    for (const p of sp) {
      if (p.arrived > head) {
        if (p !== sp[0] || !waits) glitches++;
        if (waits) head = p.arrived;
      }
      delay += head - p.sent;
      head += FRAME;
    }
    end = head;
    seen.push(...[...sp].sort((a, b) => a.arrived - b.arrived));
  }
  return { glitches, delay: delay / ps.length };
}

export type Sound = { kind: "echo" | "cough" | "backchannel" | "interruption"; at: number; ms: number };
export type Turn = { ms: number; sounds: Sound[] };

export function turns(rng: Rng, n: number): Turn[] {
  return Array.from({ length: n }, () => {
    const ms = rng.int(3_000, 20_000);
    const at = () => rng.int(300, ms - 600);
    const sounds: Sound[] = [];
    if (rng.next() < 0.6) sounds.push({ kind: "echo", at: at(), ms: rng.int(300, 2_000) });
    if (rng.next() < 0.15) sounds.push({ kind: "cough", at: at(), ms: rng.int(80, 200) });
    if (rng.next() < 0.25) sounds.push({ kind: "backchannel", at: at(), ms: rng.int(180, 420) });
    if (rng.next() < 0.3) sounds.push({ kind: "interruption", at: at(), ms: rng.int(1_000, 4_000) });
    return { ms, sounds: sounds.sort((a, b) => a.at - b.at) };
  });
}

export const POLICIES = ["ignore the mic while the agent speaks", "stop on any sound, no echo cancellation", "stop after 200 ms of speech, echo cancelled", "duck after 150 ms, stop after 500 ms, echo cancelled"] as const;
export type Outcome = { stop?: { at: number; by: Sound["kind"] }; ducks: { at: number; by: Sound["kind"] }[] };

// ponytail: a fixed 30 ms detection delay; real VADs vary with noise and frame size.
export function bargeIn(turn: Turn, policy: (typeof POLICIES)[number]): Outcome {
  const out: Outcome = { ducks: [] };
  const i = POLICIES.indexOf(policy);
  for (const s of turn.sounds) {
    if (i === 0 || (i >= 2 && s.kind === "echo")) continue;
    const duck = i === 3 && s.ms >= 150 ? s.at + 150 : undefined;
    const stop = i === 1 ? s.at + 30 : i === 2 ? (s.ms >= 200 ? s.at + 200 : undefined) : s.ms >= 500 ? s.at + 500 : undefined;
    if (duck !== undefined && duck < turn.ms) out.ducks.push({ at: duck, by: s.kind });
    if (stop !== undefined && stop < turn.ms) return { ...out, stop: { at: stop, by: s.kind } };
  }
  return out;
}

export const WORDS_PER_SECOND = 2.6;
export const HISTORIES = ["keep the response as generated", "truncate to the audio the client received", "truncate to the audio played"] as const;

// ponytail: audio arrives at 4x real time; the stop time is the playback position.
export function unheardMs(turn: Turn, stopAt: number, history: (typeof HISTORIES)[number]): number {
  if (history === HISTORIES[0]) return turn.ms - stopAt;
  if (history === HISTORIES[1]) return Math.min(turn.ms, 4 * stopAt) - stopAt;
  return 0;
}

type VoiceEvent = { t: number; type: "agentAudioStart" | "agentAudioEnd" | "speechStart" | "speechEnd" | "played"; ms?: number };
type VoiceAction = { t: number; type: "duck" | "unduck" | "stop"; audioEndMs?: number };

export function bargeInActions(events: VoiceEvent[], opts = { duckAfter: 150, stopAfter: 500 }): VoiceAction[] {
  const out: VoiceAction[] = [];
  let speaking = false;
  let talking = false;
  let ducked = false;
  let since = 0;
  let plays: { t: number; ms: number }[] = [];
  const fire = (now: number) => {
    if (!speaking || !talking) return;
    const duckAt = since + opts.duckAfter;
    const stopAt = since + opts.stopAfter;
    if (!ducked && duckAt < stopAt && duckAt < now) {
      out.push({ t: duckAt, type: "duck" });
      ducked = true;
    }
    if (stopAt < now) {
      out.push({ t: stopAt, type: "stop", audioEndMs: plays.filter((p) => p.t <= stopAt).at(-1)?.ms ?? 0 });
      speaking = false;
      ducked = false;
    }
  };
  const unduck = (t: number) => {
    if (speaking && ducked) out.push({ t, type: "unduck" });
    ducked = false;
  };
  for (const e of events) {
    fire(e.t);
    if (e.type === "agentAudioStart") {
      speaking = true;
      ducked = false;
      plays = [];
      if (talking) since = e.t;
    } else if (e.type === "agentAudioEnd") {
      unduck(e.t);
      speaking = false;
    } else if (e.type === "speechStart") {
      talking = true;
      since = e.t;
    } else if (e.type === "speechEnd") {
      unduck(e.t);
      talking = false;
    } else if (e.type === "played" && speaking) plays.push({ t: e.t, ms: e.ms ?? 0 });
  }
  return out;
}

export function playoutSchedule(packets: { seq: number; arrived: number }[], targetMs: number) {
  const arrivals = new Map<number, number>();
  let jitter = 0;
  let prev: { seq: number; arrived: number } | undefined;
  for (const p of packets) {
    if (arrivals.has(p.seq)) continue;
    arrivals.set(p.seq, p.arrived);
    if (prev) jitter += (Math.abs(p.arrived - prev.arrived - (p.seq - prev.seq) * FRAME) - jitter) / 16;
    prev = p;
  }
  const late: number[] = [];
  const lost: number[] = [];
  let played = 0;
  if (!packets.length) return { played, late, lost, jitter };
  const t0 = packets[0]!.arrived - packets[0]!.seq * FRAME;
  for (let s = 0; s <= Math.max(...arrivals.keys()); s++) {
    const a = arrivals.get(s);
    if (a === undefined) lost.push(s);
    else if (a <= t0 + targetMs + s * FRAME) played++;
    else late.push(s);
  }
  return { played, late, lost, jitter };
}
