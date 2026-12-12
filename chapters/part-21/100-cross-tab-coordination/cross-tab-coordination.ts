import type { Rng } from "../../../lib/rng.js";

export const H1_LIMIT = 6;
export const STRATEGIES = ["no coordination", "BroadcastChannel between tabs", "Web Locks leader election", "a SharedWorker"] as const;
export type Strategy = (typeof STRATEGIES)[number];

const coordinated = (how: Strategy) => how === "Web Locks leader election" || how === "a SharedWorker";

export function connections(tabs: number, how: Strategy): { streams: number; stalled: number; forFetches: number } {
  const streams = coordinated(how) ? 1 : tabs;
  return { streams, stalled: Math.max(0, streams - H1_LIMIT), forFetches: Math.max(0, H1_LIMIT - streams) };
}

export const ARRIVAL_JITTER_MS = 50;
export const BROADCAST_MS: [number, number] = [1, 30];

export function sounds(rng: Rng, tabs: number, messages: number, how: Strategy): number {
  if (coordinated(how)) return messages;
  let played = 0;
  for (let m = 0; m < messages; m++) {
    const arrivals = Array.from({ length: tabs }, () => rng.int(0, ARRIVAL_JITTER_MS)).sort((a, b) => a - b);
    if (how === "no coordination") {
      played += tabs;
      continue;
    }
    const heard = arrivals[0]! + rng.int(...BROADCAST_MS);
    played += arrivals.filter((t) => t < heard).length;
  }
  return played;
}

export const REFRESH_MS = 150;
export const TIMER_JITTER_MS = 2_000;
export const EXPIRIES_PER_DAY = 96;

export function signOuts(rng: Rng, tabs: number, days: number, how: Strategy): number {
  if (how === "Web Locks leader election" || how === "a SharedWorker") return 0;
  let out = 0;
  for (let e = 0; e < days * EXPIRIES_PER_DAY; e++) {
    const fires = Array.from({ length: tabs }, () => rng.int(0, TIMER_JITTER_MS)).sort((a, b) => a - b);
    const window = how === "no coordination" ? REFRESH_MS : rng.int(...BROADCAST_MS);
    if (fires.slice(1).some((t) => t < fires[0]! + window)) out++;
  }
  return out;
}

export const FAILOVERS = ["Web Locks, wait for the lock", "Web Locks, steal after 3 missed heartbeats", "a SharedWorker"] as const;
export type Failover = (typeof FAILOVERS)[number];
export const RECONNECT_MS = 300;
export const HEARTBEAT_MS = 2_000;
export const MISSED = 3;

export type Loss = { kind: "close" | "freeze"; frozenMs: number };
export function losses(rng: Rng, n: number): Loss[] {
  return Array.from({ length: n }, () => (rng.next() < 0.85 ? { kind: "close", frozenMs: 0 } : { kind: "freeze", frozenMs: rng.int(1, 60) * 60_000 }));
}

export function gap(l: Loss, how: Failover): number {
  if (how === "a SharedWorker") return 0;
  if (l.kind === "close") return RECONNECT_MS;
  return how === "Web Locks, wait for the lock" ? l.frozenMs : HEARTBEAT_MS * MISSED + RECONNECT_MS;
}

export function electLeader(events: { type: "open" | "close" | "steal"; tab: string }[]): (string | null)[] {
  let holder: string | null = null;
  let queue: string[] = [];
  return events.map(({ type, tab }) => {
    if (type === "open") {
      if (holder === null) holder = tab;
      else if (holder !== tab && !queue.includes(tab)) queue.push(tab);
    } else if (type === "close") {
      if (holder === tab) holder = queue.shift() ?? null;
      else queue = queue.filter((t) => t !== tab);
    } else if (holder !== tab) {
      queue = queue.filter((t) => t !== tab);
      if (holder !== null) queue.push(holder);
      holder = tab;
    }
    return holder;
  });
}

export function dedupe(notifications: { tab: string; id: string; t: number }[], seen: string[], delayMs: number): { tab: string; id: string }[] {
  const claims = new Map<string, { tab: string; t: number }[]>();
  const shown: { tab: string; id: string }[] = [];
  const ordered = [...notifications].sort((a, b) => a.t - b.t || (a.tab < b.tab ? -1 : a.tab > b.tab ? 1 : 0));
  for (const n of ordered) {
    if (seen.includes(n.id)) continue;
    const prior = claims.get(n.id) ?? [];
    if (prior.some((c) => (c.tab === n.tab ? c.t <= n.t : c.t + delayMs <= n.t))) continue;
    shown.push({ tab: n.tab, id: n.id });
    claims.set(n.id, [...prior, { tab: n.tab, t: n.t }]);
  }
  return shown;
}
