import type { Rng } from "../../../lib/rng.js";

const exp = (rng: Rng, mean: number) => -Math.log(1 - rng.next()) * mean;

export const HOURS = { session: 720, shortSession: 12, accessToken: 1, boundCookie: 10 / 60, refreshEvery: 10 / 60 };

export type Victim = { dwell: number; revokedAfter: number; supported: boolean; ageAtTheft: number; nextVisit: number };

// Remaining time on the page after XSS fires (mean 30 min); half of infostealer victims are found and revoked (mean 7 days).
export function victims(rng: Rng, n: number): Victim[] {
  return Array.from({ length: n }, () => ({
    dwell: exp(rng, 0.5),
    revokedAfter: rng.next() < 0.5 ? exp(rng, 168) : Infinity,
    supported: rng.next() < 0.6,
    ageAtTheft: rng.next() * HOURS.shortSession,
    nextVisit: exp(rng, 20),
  }));
}

export const STORAGE = [
  { how: "access and refresh tokens in localStorage", mode: "storage", signIns: 1 },
  { how: "tokens in memory, renewed through the identity provider's session cookie", mode: "memory", signIns: 1 },
  { how: "a backend for frontend (BFF) with an HttpOnly 30-day session cookie", mode: "bff", signIns: 1 },
  { how: "a BFF with a 12-hour absolute session", mode: "short", signIns: 20 },
  { how: "a BFF with a device-bound session (DBSC) where supported", mode: "dbsc", signIns: 1 },
] as const;
export type Storage = (typeof STORAGE)[number];

export function access(v: Victim, s: Storage) {
  const replay = Math.min(v.revokedAfter, HOURS.session);
  const xss = s.mode === "storage" ? HOURS.session : s.mode === "memory" ? v.dwell + HOURS.accessToken : v.dwell;
  let stealer = replay;
  if (s.mode === "short") stealer = Math.min(v.revokedAfter, HOURS.shortSession - v.ageAtTheft);
  if (s.mode === "dbsc" && v.supported) stealer = HOURS.boundCookie;
  return { xss, stealer };
}

export function storage(vs: Victim[], s: Storage) {
  let xss = 0;
  let stealer = 0;
  for (const v of vs) {
    const a = access(v, s);
    xss += a.xss;
    stealer += a.stealer;
  }
  return { xss: xss / vs.length, stealer: stealer / vs.length, signIns: s.signIns };
}

export type Session = { stolen: boolean; ip: boolean; asn: boolean; country: boolean; ua: boolean; bound: boolean; failsStepUp: boolean };

// A day of sessions: people change IP often, network (ASN) sometimes, country rarely; stolen ones are replayed through proxies.
export function sessions(rng: Rng, legit: number, stolen: number): Session[] {
  const make = (isStolen: boolean, p: { ip: number; asn: number; country: number; ua: number }): Session => ({
    stolen: isStolen,
    ip: rng.next() < p.ip,
    asn: rng.next() < p.asn,
    country: rng.next() < p.country,
    ua: rng.next() < p.ua,
    bound: isStolen && rng.next() < 0.6,
    failsStepUp: isStolen || rng.next() < 0.02,
  });
  return [
    ...Array.from({ length: legit }, () => make(false, { ip: 0.25, asn: 0.08, country: 0.01, ua: 0.002 })),
    ...Array.from({ length: stolen }, () => make(true, { ip: 0.97, asn: 0.7, country: 0.3, ua: 0.15 })),
  ];
}

export const DETECT = [
  { how: "no checks", mode: "none" },
  { how: "sign out on any IP change", mode: "ip" },
  { how: "sign out on a country or user agent change", mode: "country" },
  { how: "passkey step-up on a network, country or user agent change", mode: "stepup" },
  { how: "plus a failed device-bound refresh ends the session", mode: "bound" },
] as const;
export type Detect = (typeof DETECT)[number];

export function detect(ss: Session[], d: Detect) {
  let caught = 0;
  let signedOut = 0;
  let prompts = 0;
  for (const s of ss) {
    let out = false;
    if (d.mode === "ip") out = s.ip;
    if (d.mode === "country") out = s.country || s.ua;
    if (d.mode === "stepup" || d.mode === "bound") {
      const flagged = s.asn || s.country || s.ua;
      if (flagged && !s.stolen) prompts++;
      out = flagged && s.failsStepUp;
      if (d.mode === "bound" && s.bound) out = true;
    }
    if (out && s.stolen) caught++;
    if (out && !s.stolen) signedOut++;
  }
  return { caught, signedOut, prompts };
}

export const REFRESH = [
  { how: "a 30-day refresh token, no rotation", mode: "plain" },
  { how: "rotation with reuse detection, token kept in storage", mode: "rotate-stored" },
  { how: "rotation with reuse detection, token in memory only", mode: "rotate-memory" },
  { how: "DPoP-bound with a non-extractable key, no server nonce", mode: "dpop" },
  { how: "DPoP-bound with server-provided nonces", mode: "dpop-nonce" },
] as const;
export type Refresh = (typeof REFRESH)[number];

// XSS steals the refresh token and uses it at once from the attacker's server; the page refreshes every 10 minutes while open.
export function stolenRefresh(v: Victim, r: Refresh) {
  const legitRefresh = v.dwell >= HOURS.refreshEvery ? HOURS.refreshEvery : v.dwell + v.nextVisit;
  if (r.mode === "plain") return HOURS.session;
  if (r.mode === "rotate-stored") return legitRefresh;
  if (r.mode === "rotate-memory") return v.dwell >= HOURS.refreshEvery ? HOURS.refreshEvery : HOURS.session;
  if (r.mode === "dpop") return v.dwell + HOURS.refreshEvery;
  return v.dwell;
}

export function refresh(vs: Victim[], r: Refresh) {
  const hs = vs.map((v) => stolenRefresh(v, r)).sort((a, b) => a - b);
  return { mean: hs.reduce((a, b) => a + b, 0) / hs.length, overADay: hs.filter((h) => h > 24).length };
}

import { createHash } from "node:crypto";

export type DpopProof = { header: { typ?: string; alg?: string; jwk?: Record<string, unknown> }; payload: { jti: string; htm: string; htu: string; iat: number; ath?: string; nonce?: string } };
export type DpopContext = { method: string; url: string; now: number; accessToken?: string; nonce?: string; seen: Set<string>; algs: string[]; skew: number };

const target = (u: string) => {
  const url = new URL(u);
  return `${url.protocol}//${url.host}${url.pathname}`;
};

export function checkDpopProof(proof: DpopProof, ctx: DpopContext): { ok: true } | { ok: false; error: string } {
  const { header: h, payload: p } = proof;
  const fail = (error: string) => ({ ok: false as const, error });
  if (h.typ !== "dpop+jwt") return fail("typ");
  if (!h.alg || h.alg === "none" || !ctx.algs.includes(h.alg)) return fail("alg");
  if (!h.jwk || "d" in h.jwk) return fail("jwk");
  if (p.htm !== ctx.method) return fail("htm");
  if (target(p.htu) !== target(ctx.url)) return fail("htu");
  if (Math.abs(ctx.now - p.iat) > ctx.skew) return fail("iat");
  if (ctx.nonce !== undefined && p.nonce !== ctx.nonce) return fail("nonce");
  if (ctx.accessToken !== undefined && p.ath !== createHash("sha256").update(ctx.accessToken).digest("base64url")) return fail("ath");
  if (ctx.seen.has(p.jti)) return fail("replay");
  ctx.seen.add(p.jti);
  return { ok: true };
}

export function createRefreshStore(opts: { lifetimeMs: number }) {
  const families = new Map<string, { startedAt: number; revoked: boolean; n: number }>();
  const tokens = new Map<string, { family: string; used: boolean }>();
  return {
    start(family: string, now: number) {
      if (families.has(family)) throw new Error(`family ${family} exists`);
      families.set(family, { startedAt: now, revoked: false, n: 0 });
      const token = `${family}.0`;
      tokens.set(token, { family, used: false });
      return token;
    },
    refresh(token: string, now: number): { ok: true; token: string } | { ok: false; error: string } {
      const t = tokens.get(token);
      if (!t) return { ok: false, error: "unknown" };
      const f = families.get(t.family)!;
      if (f.revoked) return { ok: false, error: "revoked" };
      if (now - f.startedAt >= opts.lifetimeMs) return { ok: false, error: "expired" };
      if (t.used) {
        f.revoked = true;
        return { ok: false, error: "reused" };
      }
      t.used = true;
      const next = `${t.family}.${++f.n}`;
      tokens.set(next, { family: t.family, used: false });
      return { ok: true, token: next };
    },
    revoke(family: string) {
      const f = families.get(family);
      if (f) f.revoked = true;
    },
  };
}
