/**
 * A primary database takes the writes and two replicas copy them a little later. A user who
 * reads from a replica straight after writing can be shown the old value. This models where
 * each read goes, what it sees, and what that costs the primary.
 */

/** How far a server's history goes: which timeline it is on, and the last commit it has. */
export type Token = { timeline: number; lsn: number };
export type Replica = Token & { name: string };
/** forks.get(n) is the last commit timeline n shares with the one before it. */
export type Forks = ReadonlyMap<number, number>;
export type Strategy = { kind: "any" } | { kind: "pin"; ms: number } | { kind: "primary" } | { kind: "token" } | { kind: "wait"; ms: number };

export const NOTHING: Token = { timeline: 1, lsn: 0 };

/** A number in [0, 1) fixed by its keys, so every run sees the same users and pauses. */
export function chance(...keys: number[]): number {
  let hash = 2166136261;
  for (const key of keys) {
    hash = Math.imul(hash ^ key, 16777619);
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    hash ^= hash >>> 13;
  }
  return (hash >>> 0) / 4294967296;
}

export type Lag = { name: string; baseMs: number; pauses: [from: number, to: number][] };

/** A replica is usually a little behind. Now and then it stops replaying for a few seconds. */
export function lagging(name: string, baseMs: number, pauseMs: number, everyMs: number, seed: number, untilMs: number): Lag {
  const pauses: [number, number][] = [];
  for (let start = 0, i = 0; start < untilMs; start += everyMs, i += 1) {
    const from = start + Math.floor(chance(seed, i) * (everyMs - pauseMs));
    pauses.push([from, from + pauseMs]);
  }
  return { name, baseMs, pauses };
}

/** Everything committed up to this moment is on the replica at time `at`. It never goes backwards. */
export function copiedUpTo({ baseMs, pauses }: Lag, at: number): number {
  const stopped = pauses.find(([from, to]) => at >= from && at < to);
  return (stopped ? stopped[0] : at) - baseMs;
}

/** The first moment from `at` on when the replica has what was committed at `commit`. */
export function arrivesAt({ baseMs, pauses }: Lag, commit: number, at: number): number {
  const due = Math.max(at, commit + baseMs);
  const stopped = pauses.find(([from, to]) => due >= from && due < to && from - baseMs < commit);
  return stopped ? stopped[1] : due;
}

/** The newer of two positions. A later timeline wins: its numbers replace the older one's. */
export function newer(a: Token, b: Token): Token {
  if (a.timeline !== b.timeline) return a.timeline > b.timeline ? a : b;
  return a.lsn >= b.lsn ? a : b;
}

/**
 * Whether a server has what the token saw. After a failover the new primary counts on from
 * where it branched, so the same numbers come round again with different rows behind them.
 */
export function standing(token: Token, replica: Token, forks: Forks = new Map()): "has it" | "not yet" | "lost" {
  if (replica.timeline < token.timeline) return "not yet";
  for (let timeline = token.timeline + 1; timeline <= replica.timeline; timeline += 1) {
    if (token.lsn > (forks.get(timeline) ?? 0)) return "lost";
  }
  return replica.lsn >= token.lsn ? "has it" : "not yet";
}

export type Visit = { user: number; wroteAt: number; reads: number[] };

/** Each user saves once, is redirected to the page, and comes back to it twice. */
export function visits(users = 2000, overMs = 200_000): Visit[] {
  return Array.from({ length: users }, (_, user) => {
    const wroteAt = Math.floor(chance(user, 1) * overMs);
    const redirect = 80 + Math.floor(chance(user, 2) * 320);
    return { user, wroteAt, reads: [wroteAt + redirect, wroteAt + 1_500 + Math.floor(chance(user, 3) * 2_000), wroteAt + 10_000] };
  });
}

export const replicas = (untilMs = 220_000): Lag[] => [lagging("r1", 30, 2_000, 20_000, 7, untilMs), lagging("r2", 120, 4_000, 30_000, 11, untilMs)];

/** `gone` counts pages that lacked a change the same user had already been shown. */
export type Outcome = { reads: number; stale: number; gone: number; onPrimary: number; waits: number; longestWaitMs: number };

export function simulate(strategy: Strategy, people = visits(), copies = replicas()): Outcome {
  const out: Outcome = { reads: 0, stale: 0, gone: 0, onPrimary: 0, waits: 0, longestWaitMs: 0 };
  // A position here is a commit time, which is in the same order as the commit's place in the log.
  for (const { user, wroteAt, reads } of people) {
    let seen = wroteAt; // the newest thing this user knows about: their own write
    let shownTheirChange = false;
    for (const [n, at] of reads.entries()) {
      const chosen = copies[Math.floor(chance(user, 10 + n) * copies.length)]!;
      let from: Lag | null = chosen;
      let when = at;
      if (strategy.kind === "primary" || (strategy.kind === "pin" && at - wroteAt < strategy.ms)) from = null;
      if (strategy.kind === "token" || strategy.kind === "wait") {
        const ready = [chosen, ...copies].find((copy) => copiedUpTo(copy, at) >= seen);
        if (ready) from = ready;
        else if (strategy.kind === "wait" && arrivesAt(chosen, seen, at) - at <= strategy.ms) {
          when = arrivesAt(chosen, seen, at);
          out.waits += 1;
          out.longestWaitMs = Math.max(out.longestWaitMs, when - at);
        } else {
          if (strategy.kind === "wait") out.longestWaitMs = Math.max(out.longestWaitMs, strategy.ms);
          from = null;
        }
      }
      const state = from ? copiedUpTo(from, when) : when;
      out.reads += 1;
      if (!from) out.onPrimary += 1;
      if (state < wroteAt) {
        out.stale += 1;
        if (shownTheirChange) out.gone += 1;
      } else shownTheirChange = true;
      // The token carries the newest state read as well as written, so a later page cannot be older.
      if (strategy.kind === "token" || strategy.kind === "wait") seen = Math.max(seen, state);
    }
  }
  return out;
}

export const STRATEGIES: [string, Strategy][] = [
  ["any replica", { kind: "any" }],
  ["primary for 1 s after a write", { kind: "pin", ms: 1_000 }],
  ["primary for 5 s after a write", { kind: "pin", ms: 5_000 }],
  ["always the primary", { kind: "primary" }],
  ["replica that has my position", { kind: "token" }],
  ["the same, waiting up to 200 ms", { kind: "wait", ms: 200 }],
];

export type Profile = { name: string; email: string };
/** A settings form sends every field back, including the ones the user did not touch. */
export const saveForm = (shown: Profile, change: Partial<Profile>): Profile => ({ ...shown, ...change });

/** The least busy replica that has the write. "lost" when the write is past the point where a later timeline branched. */
export function pickServer(token: Token, copies: (Replica & { busy: number })[], forks: Forks = new Map()): string {
  const ready = copies.filter((copy) => standing(token, copy, forks) === "has it").sort((a, b) => a.busy - b.busy);
  if (ready[0]) return ready[0].name;
  return copies.some((copy) => standing(token, copy, forks) === "lost") ? "lost" : "primary";
}

/**
 * A read is old when the lag is longer than the time since the write and the pin did not cover it.
 * Keep as many of the latest such reads as the share allows, and pin just past the next one.
 */
export function pinFor(reads: { sinceWriteMs: number; lagMs: number }[], allowedShare: number): number {
  const old = reads.filter((read) => read.lagMs > read.sinceWriteMs).map((read) => read.sinceWriteMs).sort((a, b) => b - a);
  const allowed = Math.floor(allowedShare * reads.length);
  return old.length <= allowed ? 0 : old[allowed]! + 1;
}
