import type { Rng } from "../../../lib/rng.js";

export type Action = { kind: "read" | "write" | "export"; clientSide: boolean; lost: boolean; forged: boolean };

// 70% reads, 20% writes, 10% exports, 60% of exports built in the browser from rows already loaded;
// 11% of browser-sent events never arrive (blockers, closed tabs); 0.5% are edited by the user before sending.
export function actions(rng: Rng, n: number): Action[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return { kind: r < 0.7 ? "read" : r < 0.9 ? "write" : "export", clientSide: rng.next() < 0.6, lost: rng.next() < 0.11, forged: rng.next() < 0.005 };
  });
}

export const RECORD = [
  { how: "the browser sends audit events", browser: true, reads: false, serverExports: false },
  { how: "the server logs writes", browser: false, reads: false, serverExports: false },
  { how: "the server logs every API call, reads included", browser: false, reads: true, serverExports: false },
  { how: "the same, with exports built on the server", browser: false, reads: true, serverExports: true },
] as const;
export type Recording = (typeof RECORD)[number];

export function record(as: Action[], p: Recording) {
  let reads = 0;
  let exports = 0;
  let forged = 0;
  for (const a of as) {
    const logged = p.browser
      ? !a.lost
      : a.kind === "write" || (a.kind === "read" && p.reads) || (a.kind === "export" && (p.serverExports || (p.reads && !a.clientSide)));
    if (p.browser && a.forged && !a.lost) forged++;
    if (logged) continue;
    if (a.kind === "read") reads++;
    if (a.kind === "export") exports++;
  }
  const per10k = (x: number) => (x / as.length) * 10_000;
  return { reads: per10k(reads), exports: per10k(exports), forged: per10k(forged) };
}

export type Ticket = { actions: number; urgent: boolean; curious: boolean; browsed: number; approval: number };

// Each ticket takes 5-40 actions; 5% are urgent; on 3% the engineer browses 20-200 records the ticket does not need;
// the customer approves access 5-240 minutes after asking.
export function tickets(rng: Rng, n: number): Ticket[] {
  return Array.from({ length: n }, () => ({
    actions: rng.int(5, 40),
    urgent: rng.next() < 0.05,
    curious: rng.next() < 0.03,
    browsed: rng.int(20, 200),
    approval: 5 + 235 * rng.next(),
  }));
}

export const SUPPORT = [
  { how: "a shared admin login", named: false, reach: 1, approval: false, breakGlass: false },
  { how: "log in as the customer's user", named: false, reach: 0.4, approval: false, breakGlass: false },
  { how: "scoped, 4 h access the customer approves, recorded as support acting for them", named: true, reach: 0, approval: true, breakGlass: false },
  { how: "the same, plus break-glass for urgent tickets: at once, alerted, reviewed", named: true, reach: 0, approval: true, breakGlass: true },
] as const;
export type Support = (typeof SUPPORT)[number];

export function support(ts: Ticket[], p: Support) {
  let wrongName = 0;
  let outside = 0;
  let urgentLate = 0;
  const waits: number[] = [];
  for (const t of ts) {
    if (!p.named) wrongName += t.actions;
    if (t.curious) outside += Math.round(t.browsed * p.reach);
    const wait = !p.approval || (p.breakGlass && t.urgent) ? 0 : t.approval;
    waits.push(wait);
    if (t.urgent && wait > 30) urgentLate++;
  }
  waits.sort((a, b) => a - b);
  const per1000 = (x: number) => (x / ts.length) * 1_000;
  return { wrongName: per1000(wrongName), outside: per1000(outside), wait: waits[Math.floor(waits.length / 2)]!, urgentLate: per1000(urgentLate) };
}

export type Tamper = { dbAdmin: boolean; naive: boolean; delay: number; digest: number };

// Half the insiders hold database admin rights; 60% edit rows without recomputing hashes; they tamper 0-48 h
// after the event; the next hourly digest is 0-1 h after it.
export function tampers(rng: Rng, n: number): Tamper[] {
  return Array.from({ length: n }, () => ({ dbAdmin: rng.next() < 0.5, naive: rng.next() < 0.6, delay: 48 * rng.next(), digest: rng.next() }));
}

export const PROTECT = [
  { how: "rows in the app database", appendOnly: false, chain: false, digest: false },
  { how: "append-only: the app's role cannot UPDATE or DELETE", appendOnly: true, chain: false, digest: false },
  { how: "plus a hash chain checked every night", appendOnly: true, chain: true, digest: false },
  { how: "plus a signed digest of the chain copied off-site every hour", appendOnly: true, chain: true, digest: true },
] as const;
export type Protect = (typeof PROTECT)[number];

export function protect(ts: Tamper[], p: Protect) {
  let blocked = 0;
  let detected = 0;
  let undetected = 0;
  for (const t of ts) {
    if (p.appendOnly && !t.dbAdmin) blocked++;
    else if ((p.chain && t.naive) || (p.digest && t.delay > t.digest)) detected++;
    else undetected++;
  }
  return { blocked, detected, undetected };
}
