import type { Rng } from "../../../lib/rng.js";

/** Bitrate ladder in kbps, lowest first. */
export const LADDER = [400, 800, 1_500, 3_000, 6_000];
export const SEGMENT_S = 4;
const TICKS_PER_S = 10;

export type Ctx = { buffer: number; throughputs: number[]; last: number };
export type Rule = (ctx: Ctx) => number;

const highestBelow = (kbps: number) => Math.max(0, LADDER.filter((b) => b <= kbps).length - 1);

export const fixedRule =
  (index: number): Rule =>
  () =>
    index;

/** Picks from the last segment's measured throughput, with a 10% safety margin. */
export const throughputRule: Rule = (c) => (c.throughputs.length ? highestBelow(0.9 * c.throughputs.at(-1)!) : 0);

/** BBA-style: lowest rung below the reservoir, top rung above the cushion, linear between. */
export const bufferRule =
  (reservoir = 8, cushion = 24): Rule =>
  (c) => {
    if (c.buffer <= reservoir) return 0;
    if (c.buffer >= cushion) return LADDER.length - 1;
    return Math.floor(((c.buffer - reservoir) / (cushion - reservoir)) * (LADDER.length - 1));
  };

/** Per-second throughput in kbps that switches between good, fair and poor regimes. */
export function makeTrace(rng: Rng, seconds: number): number[] {
  const means = [5_000, 2_000, 600];
  let regime = 0;
  const out: number[] = [];
  for (let s = 0; s < seconds; s++) {
    if (rng.next() < 0.03) regime = rng.int(0, 2);
    out.push(Math.round(means[regime]! * (0.6 + 0.8 * rng.next())));
  }
  return out;
}

export type Session = { bitrates: number[]; stalls: number; stallS: number; startupS: number; switches: number; qoe: number };

/** Plays a video of `segments` segments over the trace in 0.1 s ticks. */
export function simulate(trace: number[], rule: Rule, segments = 75, maxBufferS = 30, resumeS = SEGMENT_S): Session {
  const throughput = (tick: number) => trace[Math.floor(tick / TICKS_PER_S) % trace.length]!;
  const bitrates: number[] = [];
  const throughputs: number[] = [];
  let buffer = 0;
  let played = 0;
  let playing = false;
  let startup = -1;
  let stalls = 0;
  let stallTicks = 0;
  let dl: { left: number; index: number; start: number } | null = null;
  const total = segments * SEGMENT_S * TICKS_PER_S;

  for (let tick = 0; played < total; tick++) {
    if (!dl && bitrates.length < segments && buffer < maxBufferS * TICKS_PER_S) {
      const index = rule({ buffer: buffer / TICKS_PER_S, throughputs, last: bitrates.length ? LADDER.indexOf(bitrates.at(-1)!) : 0 });
      dl = { left: LADDER[index]! * SEGMENT_S, index, start: tick };
    }
    if (dl) {
      dl.left -= throughput(tick) / TICKS_PER_S;
      if (dl.left <= 0) {
        const kbits = LADDER[dl.index]! * SEGMENT_S;
        throughputs.push(kbits / ((tick + 1 - dl.start) / TICKS_PER_S));
        bitrates.push(LADDER[dl.index]!);
        buffer += SEGMENT_S * TICKS_PER_S;
        dl = null;
      }
    }
    const allIn = bitrates.length === segments;
    if (!playing && buffer > 0 && (buffer >= resumeS * TICKS_PER_S || allIn)) {
      playing = true;
      if (startup < 0) startup = tick + 1;
    }
    if (playing) {
      buffer--;
      played++;
      if (buffer === 0 && played < total) {
        playing = false;
        stalls++;
      }
    } else if (startup >= 0) stallTicks++;
  }

  const switches = bitrates.slice(1).filter((b, i) => b !== bitrates[i]).length;
  const stallS = stallTicks / TICKS_PER_S;
  const startupS = startup / TICKS_PER_S;
  return { bitrates, stalls, stallS, startupS, switches, qoe: qoe(bitrates, stallS, startupS) };
}

/** Linear QoE per segment, as in the MPC paper: quality minus switch magnitude minus weighted stall and startup seconds. */
export function qoe(bitrates: number[], stallS: number, startupS: number): number {
  const mbps = bitrates.map((b) => b / 1_000);
  const mu = LADDER.at(-1)! / 1_000;
  const quality = mbps.reduce((a, b) => a + b, 0);
  const jumps = mbps.slice(1).reduce((a, b, i) => a + Math.abs(b - mbps[i]!), 0);
  return (quality - jumps - mu * (stallS + startupS)) / mbps.length;
}

/** Buffer rule capped by a throughput estimate; climbs one rung at a time and only with headroom. */
export const hybridRule: Rule = (c) => {
  const recent = c.throughputs.slice(-3);
  const est = recent.length ? recent.length / recent.reduce((a, t) => a + 1 / t, 0) : 0;
  const byTput = highestBelow(0.9 * est);
  const byBuf = bufferRule(8, 54)(c);
  const target = c.buffer < 12 ? Math.min(byTput, byBuf) : Math.max(byTput, byBuf);
  if (target > c.last) return est >= 1.2 * LADDER[c.last + 1]! || c.buffer > 40 ? c.last + 1 : c.last;
  if (target < c.last && c.buffer > 20 && est >= LADDER[c.last]!) return c.last;
  return target;
};

/** Size-bounded LRU of downloaded segments, keyed by index and bitrate; sizes in kbits. */
export function createSegmentCache(capacityKbits: number) {
  const entries = new Map<string, number>();
  let used = 0;
  const key = (index: number, bitrate: number) => `${index}@${bitrate}`;
  return {
    put(index: number, bitrate: number) {
      const k = key(index, bitrate);
      const size = bitrate * SEGMENT_S;
      if (size > capacityKbits) return;
      if (entries.has(k)) used -= entries.get(k)!;
      entries.delete(k);
      while (used + size > capacityKbits) {
        const [oldest, s] = entries.entries().next().value!;
        entries.delete(oldest);
        used -= s;
      }
      entries.set(k, size);
      used += size;
    },
    has(index: number, bitrate: number): boolean {
      const k = key(index, bitrate);
      const size = entries.get(k);
      if (size === undefined) return false;
      entries.delete(k);
      entries.set(k, size);
      return true;
    },
    used: () => used,
  };
}
