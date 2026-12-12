import type { Rng } from "../../../lib/rng.js";

const SESSION = 720;
const DAY = 1_440;

export type Leaver = { hrLag: number; session: number; rememberMe: boolean; refresh: number; scim: number; token: number; tab: number };

// Minutes after HR ends the contract: IdP disabled 0-40 later; the app session has 0-12 h left; 40% have a
// remember-me token with 0-30 days left; the next SCIM run is 0-40 after the IdP change; 50% leave a tab open 0-8 h.
export function leavers(rng: Rng, n: number): Leaver[] {
  return Array.from({ length: n }, () => ({
    hrLag: 40 * rng.next(),
    session: SESSION * rng.next(),
    rememberMe: rng.next() < 0.4,
    refresh: 30 * DAY * rng.next(),
    scim: 40 * rng.next(),
    token: rng.next(),
    tab: rng.next() < 0.5 ? 480 * rng.next() : 0,
  }));
}

export const OFFBOARD = [
  { how: "SSO only: 12 h app sessions, 30 day remember-me", scim: false, revoke: false, signal: false },
  { how: "plus SCIM active=false every 40 min: no new sign-ins or renewals", scim: true, revoke: false, signal: false },
  { how: "plus deactivation revokes sessions and refresh tokens (60 min access tokens)", scim: true, revoke: true, signal: false },
  { how: "plus a session-revoked event from the IdP, 5 min tokens, tabs signed out", scim: true, revoke: true, signal: true },
] as const;
export type Offboard = (typeof OFFBOARD)[number];

// Minutes after termination of the last request that works, and of the last moment an open tab shows data.
export function accessEnds(l: Leaver, p: Offboard) {
  const idp = l.hrLag;
  const deact = idp + l.scim;
  const renewable = l.rememberMe ? Math.max(p.scim ? Math.min(l.refresh, deact) : l.refresh, idp) : idp;
  let end = l.session;
  while (end < renewable) end += SESSION;
  if (p.revoke) end = Math.min(end, deact + 60 * l.token);
  if (p.signal) end = Math.min(end, idp + 1 + 5 * l.token);
  return { end, tab: p.signal ? Math.min(l.tab, idp + 1) : l.tab };
}

export function offboard(ls: Leaver[], p: Offboard) {
  const ends = ls.map((l) => accessEnds(l, p));
  const sorted = ends.map((e) => e.end).sort((a, b) => a - b);
  const per1000 = (x: number) => (x / ls.length) * 1_000;
  return {
    median: sorted[Math.floor(sorted.length / 2)]!,
    afterHour: per1000(ends.filter((e) => e.end > 60).length),
    afterDay: per1000(ends.filter((e) => e.end > DAY).length),
    tabs: per1000(ends.filter((e) => e.tab > 60).length),
  };
}

export type Account = { password: boolean; token: boolean; integration: boolean; known: boolean; oauth: boolean };

// 15% kept a password from before SSO; 20% made an API token, half used by a team integration (90% of those
// known to admins); 10% granted a third-party OAuth app.
export function accounts(rng: Rng, n: number): Account[] {
  return Array.from({ length: n }, () => ({
    password: rng.next() < 0.15,
    token: rng.next() < 0.2,
    integration: rng.next() < 0.5,
    known: rng.next() < 0.9,
    oauth: rng.next() < 0.1,
  }));
}

export const CREDENTIALS = [
  { how: "SSO only: the IdP refuses new SSO sign-ins", scim: false, tokens: false, service: false },
  { how: "SCIM deactivates the account: every sign-in refused", scim: true, tokens: false, service: false },
  { how: "deactivation also revokes the person's API tokens and OAuth grants", scim: true, tokens: true, service: false },
  { how: "the same, after moving known integrations to service accounts", scim: true, tokens: true, service: true },
] as const;
export type Credentials = (typeof CREDENTIALS)[number];

export function credentials(as: Account[], p: Credentials) {
  let working = 0;
  let broken = 0;
  for (const a of as) {
    if ((!p.scim && a.password) || (!p.tokens && (a.token || a.oauth))) working++;
    if (p.tokens && a.token && a.integration && !(p.service && a.known)) broken++;
  }
  const per1000 = (x: number) => (x / as.length) * 1_000;
  return { working: per1000(working), broken: per1000(broken) };
}

export type Change = { day: number; leave: boolean; signIn: number; hand: boolean; sync: number };

// Over 90 days, 60% of changes are team moves and 40% departures. The next sign-in comes 0-6 days later, or 0-60 for
// the 20% with remember-me. 5% of movers had a grant added by hand in the app.
export function changes(rng: Rng, n: number): Change[] {
  return Array.from({ length: n }, () => ({
    day: 90 * rng.next(),
    leave: rng.next() < 0.4,
    signIn: rng.next() < 0.2 ? 60 * rng.next() : 6 * rng.next(),
    hand: rng.next() < 0.05,
    sync: rng.next(),
  }));
}

export const SYNC = [
  { how: "just-in-time: account and groups set from the SSO assertion at sign-in", every: 0, reconcile: false },
  { how: "SCIM full sync every night", every: 1, reconcile: false },
  { how: "SCIM changes pushed every 40 min", every: 40 / DAY, reconcile: false },
  { how: "the same, plus a weekly reconcile of grants the IdP does not explain", every: 40 / DAY, reconcile: true },
] as const;
export type Sync = (typeof SYNC)[number];

export function drift(cs: Change[], p: Sync, horizon = 90) {
  let staleDays = 0;
  let moves = 0;
  let orphans = 0;
  let handLeft = 0;
  for (const c of cs) {
    const left = horizon - c.day;
    if (c.leave) {
      if (p.every === 0) orphans++;
      continue;
    }
    moves++;
    staleDays += Math.min(p.every === 0 ? c.signIn : p.every * c.sync, left);
    if (!c.hand) continue;
    const hand = p.reconcile ? 7 * c.sync : Infinity;
    staleDays += Math.min(hand, left);
    if (hand >= left) handLeft++;
  }
  return { staleDays: staleDays / moves, orphans, handLeft };
}

const PATCH_OP = "urn:ietf:params:scim:api:messages:2.0:PatchOp";
const SCALARS = new Set(["userName", "displayName", "name.givenName", "name.familyName"]);
const MEMBER_FILTER = /^members\[value eq "([^"]*)"\]$/;

type Member = { value: string };
type Resource = Record<string, unknown> & { members?: Member[]; name?: Record<string, unknown> };
type PatchResult = { ok: true; resource: Resource } | { ok: false; status: 400; scimType: string };

class ScimError extends Error {}

function bool(v: unknown) {
  if (typeof v === "boolean") return v;
  if (typeof v === "string" && /^(true|false)$/i.test(v)) return v.toLowerCase() === "true";
  throw new ScimError("invalidValue");
}

function setPath(r: Resource, path: string, op: string, value: unknown) {
  if (path === "active") {
    if (op === "remove") delete r.active;
    else r.active = bool(value);
  } else if (path === "name") {
    if (op === "remove") delete r.name;
    else if (value && typeof value === "object") r.name = { ...r.name, ...(value as object) };
    else throw new ScimError("invalidValue");
  } else if (SCALARS.has(path)) {
    const [head, sub] = path.split(".") as [string, string | undefined];
    if (!sub) {
      if (op === "remove") delete r[head];
      else r[head] = value;
    } else {
      const name = { ...r.name };
      if (op === "remove") delete name[sub];
      else name[sub] = value;
      r.name = name;
    }
  } else if (path === "members") {
    const ids = Array.isArray(value) ? value.map((m: Member) => m.value) : [];
    const current = r.members ?? [];
    if (op === "add") r.members = [...current, ...ids.filter((id, i) => !current.some((m) => m.value === id) && ids.indexOf(id) === i).map((value) => ({ value }))];
    else if (op === "replace") r.members = ids.map((value) => ({ value }));
    else r.members = value === undefined ? [] : current.filter((m) => !ids.includes(m.value));
  } else {
    const m = MEMBER_FILTER.exec(path);
    if (!m || op !== "remove") throw new ScimError("invalidPath");
    r.members = (r.members ?? []).filter((x) => x.value !== m[1]);
  }
}

export function applyPatch(resource: Resource, body: { schemas?: string[]; Operations?: unknown }): PatchResult {
  try {
    if (!body.schemas?.includes(PATCH_OP) || !Array.isArray(body.Operations)) throw new ScimError("invalidSyntax");
    const r: Resource = structuredClone(resource);
    for (const o of body.Operations as { op?: unknown; path?: string; value?: unknown }[]) {
      const op = typeof o.op === "string" ? o.op.toLowerCase() : "";
      if (!["add", "replace", "remove"].includes(op)) throw new ScimError("invalidSyntax");
      if (o.path !== undefined) setPath(r, o.path, op, o.value);
      else if (op === "remove") throw new ScimError("noTarget");
      else if (o.value && typeof o.value === "object" && !Array.isArray(o.value)) for (const [k, v] of Object.entries(o.value)) setPath(r, k, op, v);
      else throw new ScimError("invalidValue");
    }
    return { ok: true, resource: r };
  } catch (e) {
    if (e instanceof ScimError) return { ok: false, status: 400, scimType: e.message };
    throw e;
  }
}

const SESSION_REVOKED = "https://schemas.openid.net/secevent/caep/event-type/session-revoked";

type Subject = { format: string; iss?: string; sub?: string; email?: string };
type SecurityEvent = { jti: string; iat: number; sub_id: Subject; events: Record<string, { event_timestamp?: number }> };
type AccessToken = { iss: string; sub: string; email?: string; iat: number; exp: number };

function subjectKey(s: Subject) {
  if (s.format === "iss_sub" && s.iss && s.sub) return `iss_sub ${s.iss} ${s.sub}`;
  if (s.format === "email" && s.email) return `email ${s.email.toLowerCase()}`;
  return undefined;
}

export function createRevocationList({ maxTokenLife }: { maxTokenLife: number }) {
  const cutoffs = new Map<string, number>();
  const seen = new Map<string, number>();
  return {
    receive(set: SecurityEvent): "applied" | "duplicate" | "ignored" {
      if (seen.has(set.jti)) return "duplicate";
      const event = set.events[SESSION_REVOKED];
      const key = subjectKey(set.sub_id);
      if (!event || !key) return "ignored";
      seen.set(set.jti, set.iat);
      const at = event.event_timestamp ?? set.iat;
      cutoffs.set(key, Math.max(cutoffs.get(key) ?? -Infinity, at));
      return "applied";
    },
    allows(t: AccessToken, now: number) {
      if (t.exp <= now) return false;
      const keys = [subjectKey({ format: "iss_sub", iss: t.iss, sub: t.sub }), t.email ? subjectKey({ format: "email", email: t.email }) : undefined];
      return keys.every((k) => k === undefined || !(t.iat <= (cutoffs.get(k) ?? -Infinity)));
    },
    prune(now: number) {
      const before = now - maxTokenLife;
      let removed = 0;
      for (const [k, at] of cutoffs) if (at <= before) (cutoffs.delete(k), removed++);
      for (const [j, iat] of seen) if (iat <= before) seen.delete(j);
      return removed;
    },
    size: () => cutoffs.size,
  };
}
