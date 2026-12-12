import type { Rng } from "../../../lib/rng.js";

export const KINDS = ["injection", "session", "logic", "supply chain", "data exposure"] as const;
export type Kind = (typeof KINDS)[number];

export type Threat = { id: string; kind: Kind; boundary: boolean; likelihood: number; impact: number; cost: number; listed: number };

// likelihood per year, impact in $k, cost in engineer-days
export function threats(rng: Rng, n: number): Threat[] {
  return Array.from({ length: n }, (_, i) => {
    const kind = KINDS[Math.floor(rng.next() * KINDS.length)]!;
    return {
      id: `T${String(i + 1).padStart(2, "0")}`,
      kind,
      boundary: rng.next() < 0.6,
      likelihood: Math.round(Math.min(0.9, 0.02 - Math.log(1 - rng.next()) * 0.15) * 100) / 100,
      impact: Math.round(Math.min(5000, 10 / Math.pow(1 - rng.next(), 0.9))),
      cost: Math.max(1, Math.ceil(-Math.log(1 - rng.next()) * 6)),
      listed: rng.next(),
    };
  });
}

export const loss = (t: Threat) => t.likelihood * t.impact;

export const ORDERS = [
  { how: "the order the pen test report listed them", key: (t: Threat) => t.listed },
  { how: "highest impact first", key: (t: Threat) => -t.impact },
  { how: "highest expected loss first (likelihood x impact)", key: (t: Threat) => -loss(t) },
  { how: "highest expected loss per engineer-day", key: (t: Threat) => -loss(t) / t.cost },
] as const;
export type Order = (typeof ORDERS)[number];

export const DAYS_PER_YEAR = 120;

// Fixes run one after another; a threat costs loss x the share of the year it stays open.
export function burnDown(ts: Threat[], order: Order, days = DAYS_PER_YEAR) {
  const sorted = [...ts].sort((a, b) => order.key(a) - order.key(b) || (a.id < b.id ? -1 : 1));
  let used = 0;
  let yearLoss = 0;
  let fixed = 0;
  let left = 0;
  for (const t of sorted) {
    used += t.cost;
    const open = Math.min(1, used / days);
    yearLoss += loss(t) * open;
    if (used <= days) fixed++;
    else left += loss(t);
  }
  return { yearLoss: Math.round(yearLoss), fixed, left: Math.round(left) };
}

export const FINDERS = [
  { how: "an OWASP Top 10 checklist", p: { injection: 0.8, session: 0.6, logic: 0.1, "supply chain": 0.4, "data exposure": 0.4 }, boundary: 0, abuse: false },
  { how: "a data-flow diagram, asking what can go wrong at each trust boundary", p: { injection: 0.5, session: 0.5, logic: 0.3, "supply chain": 0.5, "data exposure": 0.5 }, boundary: 0.85, abuse: false },
  { how: "plus abuse cases written with product", p: { injection: 0.5, session: 0.5, logic: 0.3, "supply chain": 0.5, "data exposure": 0.5 }, boundary: 0.85, abuse: true },
] as const;
export type Finder = (typeof FINDERS)[number];

// Business logic flaws do not show on a data-flow diagram; only abuse cases surface them.
export const findChance = (t: Threat, f: Finder) => {
  if (t.kind === "logic") return f.abuse ? 0.75 : f.p.logic;
  return f.boundary && t.boundary ? f.boundary : f.p[t.kind];
};

export function find(ts: Threat[], draws: number[], f: Finder) {
  let found = 0;
  let missedLoss = 0;
  ts.forEach((t, i) => {
    if (draws[i]! < findChance(t, f)) found++;
    else missedLoss += loss(t);
  });
  return { found, missedLoss: Math.round(missedLoss) };
}

export type Change = { touchesBoundary: boolean; addsThreat: boolean; day: number; flagged: boolean; sessionFinds: boolean; reviewerFinds: boolean };

export function changes(rng: Rng, n: number): Change[] {
  return Array.from({ length: n }, (_, i) => {
    const touchesBoundary = rng.next() < 0.15;
    return {
      touchesBoundary,
      addsThreat: rng.next() < (touchesBoundary ? 0.3 : 0.015),
      day: Math.floor((i * 365) / n),
      flagged: rng.next() < 0.85,
      sessionFinds: rng.next() < 0.9,
      reviewerFinds: rng.next() < 0.5,
    };
  });
}

export const CADENCE = [
  { how: "a yearly review of the whole app", perChange: 0, triggered: false, yearly: true },
  { how: "a threat question on every pull request", perChange: 0.25, triggered: false, yearly: false },
  { how: "a session when a change touches a trust boundary, plus the yearly review", perChange: 0, triggered: true, yearly: true },
] as const;
export type Cadence = (typeof CADENCE)[number];

const REVIEW_DAY = 364;

// Threat-days: how long each new threat stays open before someone sees it.
export function cadence(cs: Change[], c: Cadence) {
  let threatDays = 0;
  let openAtYearEnd = 0;
  let hours = c.yearly ? 40 : 0;
  for (const ch of cs) {
    hours += c.perChange;
    const sessionHeld = c.triggered && ch.touchesBoundary && ch.flagged;
    if (sessionHeld) hours += 3;
    if (!ch.addsThreat) continue;
    const seen = sessionHeld ? ch.sessionFinds : c.perChange > 0 && ch.reviewerFinds;
    if (seen) continue;
    if (c.yearly) threatDays += REVIEW_DAY - ch.day;
    else {
      threatDays += 365 - ch.day;
      openAtYearEnd++;
    }
  }
  return { threatDays, openAtYearEnd, hours: Math.round(hours) };
}

export type Flow = { from: string; to: string; data: string };

export function crossings(zones: Record<string, string>, flows: Flow[]) {
  const seen = new Set<string>();
  const out: (Flow & { boundary: string })[] = [];
  for (const f of flows) {
    const a = zones[f.from];
    const b = zones[f.to];
    if (a === undefined) throw new Error(`no zone for ${f.from}`);
    if (b === undefined) throw new Error(`no zone for ${f.to}`);
    const key = `${f.from}\u0000${f.to}\u0000${f.data}`;
    if (a === b || seen.has(key)) continue;
    seen.add(key);
    out.push({ ...f, boundary: `${a} -> ${b}` });
  }
  return out;
}

export function planFixes(
  ts: { id: string; likelihood: number; impact: number; cost: number }[],
  { capacity, quarters }: { capacity: number; quarters: number },
) {
  const ratio = (t: (typeof ts)[number]) => (t.likelihood * t.impact) / t.cost;
  const ranked = [...ts].sort((a, b) => ratio(b) - ratio(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const unschedulable = ranked.filter((t) => t.cost > capacity).map((t) => t.id);
  let pending = ranked.filter((t) => t.cost <= capacity);
  const plan: string[][] = [];
  for (let q = 0; q < quarters; q++) {
    let room = capacity;
    const taken: string[] = [];
    pending = pending.filter((t) => {
      if (t.cost > room) return true;
      room -= t.cost;
      taken.push(t.id);
      return false;
    });
    plan.push(taken);
  }
  return { quarters: plan, left: pending.map((t) => t.id), unschedulable };
}
