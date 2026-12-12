import type { Rng } from "../../../lib/rng.js";

export const OPERATORS = 4;
export const HOUR = 3_600;
export const MONTH = 30 * 24 * HOUR;

export type Req = {
  kind: "human" | "agent" | "bot";
  at: number;
  operator: number;
  inBrowser: boolean;
  newPrefix: boolean;
  spoofsAgent: boolean;
  hostedBrowser: boolean;
};

// A month of traffic: 70% people, 16% declared agents (a quarter run in the user's browser), 14% bots.
export function traffic(rng: Rng, n: number): Req[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const kind = r < 0.7 ? "human" : r < 0.86 ? "agent" : "bot";
    return {
      kind,
      at: rng.next() * MONTH,
      operator: rng.int(0, OPERATORS - 1),
      inBrowser: kind === "agent" && rng.next() < 0.25,
      newPrefix: kind === "agent" && rng.next() < 0.1,
      spoofsAgent: kind === "bot" && rng.next() < 0.6,
      hostedBrowser: kind === "bot" && rng.next() < 0.2,
    };
  });
}

export const IDENTIFY = [
  { how: "the User-Agent string", by: "ua", cache: 0 },
  { how: "IP ranges the operators publish, refreshed daily", by: "ip", cache: 24 * HOUR },
  { how: "signed requests, key directory cached for 24 h", by: "sig", cache: 24 * HOUR },
  { how: "signed requests, re-fetch the directory on an unknown keyid", by: "sig", cache: 0 },
] as const;
export type Identify = (typeof IDENTIFY)[number];

// Each operator rotates its signing key once a month and adds one IP prefix; caches were filled at a random age.
export function events(rng: Rng) {
  return Array.from({ length: OPERATORS }, () => ({ rotation: rng.next() * MONTH, cacheAge: rng.next() * 24 * HOUR, prefixAdded: rng.next() * MONTH }));
}

export function identify(rs: Req[], ev: ReturnType<typeof events>, p: Identify) {
  let botsAsAgents = 0;
  let agentsMissed = 0;
  let agents = 0;
  let bots = 0;
  for (const r of rs) {
    if (r.kind === "bot") {
      bots++;
      if (p.by === "ua" && r.spoofsAgent) botsAsAgents++;
      if (p.by === "ip" && r.hostedBrowser) botsAsAgents++;
    }
    if (r.kind !== "agent") continue;
    agents++;
    const e = ev[r.operator]!;
    if (p.by === "ua") {
      if (r.inBrowser) agentsMissed++;
    } else if (p.by === "ip") {
      const stale = r.newPrefix && r.at >= e.prefixAdded && r.at < e.prefixAdded + p.cache - e.cacheAge;
      if (r.inBrowser || stale) agentsMissed++;
    } else if (r.at >= e.rotation && r.at < e.rotation + p.cache - e.cacheAge) agentsMissed++;
  }
  return { botsAsAgents, bots, agentsMissed, agents };
}

export const LIMIT = [
  { how: "per IP address, 300 an hour", key: "ip" },
  { how: "per User-Agent string, 8,000 an hour", key: "ua" },
  { how: "per verified agent, 8,000 an hour; unsigned claims refused", key: "agent" },
  { how: "the same, plus 500 an hour per end user of the agent", key: "user" },
] as const;
export type Limit = (typeof LIMIT)[number];

export type Hit = { who: "agent" | "runaway" | "scraper"; ip: number; user: number };

// One hour at the agent's front door: 6,000 normal requests from 8 egress IPs for 600 users,
// one user's runaway task of 4,000, and a scraper sending 20,000 with the agent's User-Agent from 2,000 IPs.
export function hour(rng: Rng): Hit[] {
  const hits: Hit[] = [];
  for (let i = 0; i < 6_000; i++) hits.push({ who: "agent", ip: rng.int(0, 7), user: rng.int(1, 600) });
  for (let i = 0; i < 4_000; i++) hits.push({ who: "runaway", ip: rng.int(0, 7), user: 0 });
  for (let i = 0; i < 20_000; i++) hits.push({ who: "scraper", ip: 100 + rng.int(0, 1_999), user: -1 });
  for (let i = hits.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [hits[i], hits[j]] = [hits[j]!, hits[i]!];
  }
  return hits;
}

export function limit(hits: Hit[], l: Limit) {
  const used = new Map<string, number>();
  const take = (k: string, max: number) => {
    const n = used.get(k) ?? 0;
    if (n >= max) return false;
    used.set(k, n + 1);
    return true;
  };
  const served = { agent: 0, runaway: 0, scraper: 0 };
  for (const h of hits) {
    let ok: boolean;
    if (l.key === "ip") ok = take(`ip:${h.ip}`, 300);
    else if (l.key === "ua") ok = take("ua", 8_000);
    else if (h.who === "scraper") ok = false;
    else ok = (l.key === "agent" || take(`user:${h.user}`, 500)) && take("agent", 8_000);
    if (ok) served[h.who]++;
  }
  return { agentRejected: 6_000 - served.agent, runawayServed: served.runaway, scraperServed: served.scraper };
}

export const WINDOW = [
  { how: "expires 24 h after created, no nonce check", seconds: 24 * HOUR, nonce: false },
  { how: "expires 5 min after created, no nonce check", seconds: 300, nonce: false },
  { how: "expires 5 min after created, nonces remembered", seconds: 300, nonce: true },
  { how: "expires 30 s after created, nonces remembered", seconds: 30, nonce: true },
] as const;
export type Window = (typeof WINDOW)[number];
export const LEEWAY = 60;

// Agent clocks: 97% within 30 s, 2% within 3 min, 1% within 15 min, ahead or behind.
export function skews(rng: Rng, n: number) {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const max = r < 0.97 ? 30 : r < 0.99 ? 180 : 900;
    return (rng.next() * 2 - 1) * max;
  });
}

// 2% of signed requests are captured from a shared log: half replayed within 10 minutes, half within 48 h.
export function replays(rng: Rng, n: number) {
  return Array.from({ length: Math.round(n / 50) }, () => rng.next() * (rng.next() < 0.5 ? 600 : 48 * HOUR));
}

export function validity(sk: number[], rp: number[], w: Window, perHour: number) {
  const accepted = (skew: number, age: number) => {
    const created = -skew;
    return created <= age + LEEWAY && age <= created + w.seconds;
  };
  const rejected = sk.filter((s) => !accepted(s, 0)).length;
  const replayed = rp.filter((d) => !w.nonce && accepted(0, d)).length;
  return { rejected, replayed, captured: rp.length, nonces: w.nonce ? Math.round((perHour * (w.seconds + LEEWAY)) / HOUR) : 0 };
}
