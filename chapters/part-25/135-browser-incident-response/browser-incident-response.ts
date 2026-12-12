import type { Rng } from "../../../lib/rng.js";

const exp = (rng: Rng, mean: number) => -Math.log(1 - rng.next()) * mean;

export type Client = { openFor: number; returnsAfter: number; session: number; sw: boolean; dirty: boolean };

// Every client loaded the bad build before the fix; openFor is how much longer that tab stays open.
export function clients(rng: Rng, n: number): Client[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return {
      openFor: exp(rng, r < 0.5 ? 1 : r < 0.8 ? 8 : 72),
      returnsAfter: exp(rng, 24),
      session: exp(rng, 1.5),
      sw: rng.next() < 0.7,
      dirty: rng.next() < 0.03,
    };
  });
}

export const EVICT = [
  { how: "deploy the fix and wait", poll: false, skipWaiting: false, save: false },
  { how: "plus a version check that reloads tabs on a revoked build", poll: true, skipWaiting: false, save: false },
  { how: "plus a new service worker that skips waiting and drops old caches", poll: true, skipWaiting: true, save: false },
  { how: "plus saving drafts before a forced reload", poll: true, skipWaiting: true, save: true },
] as const;
export type Evict = (typeof EVICT)[number];

const POLL = 5 / 60;

// A tab reloaded by the old service worker gets the bad build again; a skip-waiting worker needs one more reload.
export function badTime(c: Client, e: Evict) {
  const forced = e.poll && c.openFor > POLL;
  if (!c.sw) {
    const hours = forced ? POLL : c.openFor;
    return { hours, end: hours, forced };
  }
  if (e.skipWaiting && forced) {
    const hours = Math.min(c.openFor, 2 * POLL);
    return { hours, end: hours, forced };
  }
  const visit = e.skipWaiting ? Math.min(c.session, 2 * POLL) : c.session;
  return { hours: c.openFor + visit, end: c.openFor + c.returnsAfter + visit, forced };
}

export function evict(cs: Client[], e: Evict) {
  let hours = 0;
  let dayLater = 0;
  let lost = 0;
  for (const c of cs) {
    const b = badTime(c, e);
    hours += b.hours;
    if (b.end > 24) dayLater++;
    if (b.forced && c.dirty && !e.save) lost++;
  }
  return { hours: Math.round(hours), dayLater, lost };
}

export const REVOKE = [
  { how: "fix the code only", mode: "none" },
  { how: "revoke every session", mode: "all" },
  { how: "revoke sessions whose requests carried the bad build's id", mode: "build" },
  { how: "plus revoke tokens issued while the bad build was live", mode: "window" },
] as const;
export type Revoke = (typeof REVOKE)[number];

// 400,000 sessions; 90,000 ran the bad build signed in, 5% of them offline or idle so no request carried its id; 150,000 got tokens during the window.
export function revoke(r: Revoke, total = 400_000, exposed = 90_000, silent = 0.05, issued = 150_000) {
  const missed = Math.round(exposed * silent);
  if (r.mode === "none") return { usable: exposed, signedOut: 0 };
  if (r.mode === "all") return { usable: 0, signedOut: total };
  if (r.mode === "build") return { usable: missed, signedOut: exposed - missed };
  return { usable: 0, signedOut: issued };
}

export type Incident = { thirdParty: boolean; newDomain: boolean; errors: boolean; reported: number; alerted: number; csp: number };

export function incidents(rng: Rng, n: number): Incident[] {
  return Array.from({ length: n }, () => ({
    thirdParty: rng.next() < 0.3,
    newDomain: rng.next() < 0.8,
    errors: rng.next() < 0.4,
    reported: exp(rng, 48),
    alerted: exp(rng, 2),
    csp: exp(rng, 0.25),
  }));
}

export const DETECT = [
  { how: "customer reports", alerts: false, csp: false, sri: false },
  { how: "plus alerts on client error rates", alerts: true, csp: false, sri: false },
  { how: "plus CSP violation reports for unknown endpoints", alerts: true, csp: true, sri: false },
  { how: "plus integrity hashes on third-party scripts", alerts: true, csp: true, sri: true },
] as const;
export type Detect = (typeof DETECT)[number];

export function detect(is: Incident[], d: Detect) {
  let hours = 0;
  let withinHour = 0;
  let prevented = 0;
  for (const i of is) {
    if (d.sri && i.thirdParty) {
      prevented++;
      continue;
    }
    let t = i.reported;
    if (d.alerts && i.errors) t = Math.min(t, i.alerted);
    if (d.csp && i.newDomain) t = Math.min(t, i.csp);
    hours += t;
    if (t <= 1) withinHour++;
  }
  return { hours: Math.round(hours), withinHour, prevented };
}

const CSD_TYPES = ["cache", "clientHints", "cookies", "executionContexts", "prefetchCache", "prerenderCache", "storage"];

export function parseClearSiteData(value: string) {
  const found = new Set<string>();
  for (const part of value.split(",")) {
    const m = /^"([^"]*)"$/.exec(part.trim());
    if (!m) continue;
    if (m[1] === "*") CSD_TYPES.forEach((t) => found.add(t));
    else if (CSD_TYPES.includes(m[1]!)) found.add(m[1]!);
  }
  if (found.has("cache") || found.has("cookies")) found.add("clientHints");
  return CSD_TYPES.filter((t) => found.has(t));
}

export function reloadDecision(build: number, policy: { revoked: number[]; minimum: number }, tab: { dirty: boolean; hidden: boolean; idleMs: number }) {
  const reload = tab.dirty ? "save-then-reload" : "reload";
  if (policy.revoked.includes(build)) return reload;
  if (build < policy.minimum) return tab.hidden || tab.idleMs >= 300_000 ? reload : "reload-when-idle";
  return "none";
}
