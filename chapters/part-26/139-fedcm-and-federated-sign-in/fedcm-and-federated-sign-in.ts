import type { Rng } from "../../../lib/rng.js";

export type Visit = { thirdParty: boolean; fedcm: boolean; idpSession: boolean; starts: boolean };

// Browser shares, third-party cookie availability and FedCM support are assumptions, not market data.
export function visits(rng: Rng, n: number): Visit[] {
  return Array.from({ length: n }, () => {
    const chromium = rng.next() < 0.65;
    return {
      thirdParty: chromium && rng.next() < 0.8,
      fedcm: chromium,
      idpSession: rng.next() < 0.7,
      starts: rng.next() < 0.05,
    };
  });
}

export const METHODS = [
  { how: "an IdP iframe button that relies on third-party cookies", id: "iframe" },
  { how: "a popup to the IdP", id: "popup" },
  { how: "a full-page redirect", id: "redirect" },
  { how: "FedCM only", id: "fedcm" },
  { how: "FedCM, with a redirect where it is missing", id: "fedcm+redirect" },
] as const;
export type Method = (typeof METHODS)[number];

export function signIn(v: Visit, m: Method) {
  const works = m.id === "iframe" ? v.thirdParty : m.id === "fedcm" ? v.fedcm : true;
  const redirected = m.id === "redirect" || (m.id === "fedcm+redirect" && !v.fedcm);
  return { works, navigations: redirected ? 2 : 0, seen: m.id === "iframe" && v.thirdParty && v.idpSession };
}

export function methods(vs: Visit[], m: Method) {
  let completed = 0;
  let broken = 0;
  let navigations = 0;
  let seen = 0;
  for (const v of vs) {
    const s = signIn(v, m);
    if (s.seen && !v.starts) seen++;
    if (!v.starts) continue;
    if (s.works) completed++;
    else broken++;
    navigations += s.works ? s.navigations : 0;
  }
  return { completed, broken, navigations, seen };
}

export const ATTACKS = ["forged", "other site", "replayed", "expired", "login csrf"] as const;
export type Attack = (typeof ATTACKS)[number];

export function attacks(rng: Rng, n: number): Attack[] {
  const cut = [0.3, 0.55, 0.75, 0.85];
  return Array.from({ length: n }, () => {
    const r = rng.next();
    const i = cut.findIndex((c) => r < c);
    return ATTACKS[i === -1 ? 4 : i]!;
  });
}

export const CHECKS = [
  { how: "decode the token in the browser and trust it", rejects: [] as Attack[] },
  { how: "verify signature and expiry on the server", rejects: ["forged", "expired"] as Attack[] },
  { how: "plus exact iss and aud", rejects: ["forged", "expired", "other site"] as Attack[] },
  { how: "plus a one-time nonce tied to the browser session", rejects: ["forged", "expired", "other site", "replayed", "login csrf"] as Attack[] },
] as const;
export type Check = (typeof CHECKS)[number];

// Login CSRF signs the victim into the attacker's account; every other accepted token takes over an account.
export function check(as: Attack[], c: Check) {
  let takeovers = 0;
  let wrongAccount = 0;
  for (const a of as) {
    if (c.rejects.includes(a)) continue;
    if (a === "login csrf") wrongAccount++;
    else takeovers++;
  }
  return { takeovers, wrongAccount };
}

export type Claim = { attacker: boolean; verified: boolean; trusted: boolean; drops: boolean };

// Attackers pre-register a victim's email at an IdP; a few use a trusted IdP that recycled the address.
export function claims(rng: Rng, legit: number, attackers: number): Claim[] {
  const out: Claim[] = [];
  for (let i = 0; i < legit; i++) out.push({ attacker: false, verified: rng.next() < 0.93, trusted: rng.next() < 0.9, drops: rng.next() < 0.1 });
  for (let i = 0; i < attackers; i++) {
    const r = rng.next();
    out.push({ attacker: true, verified: r < 0.18, trusted: r < 0.03, drops: false });
  }
  return out;
}

export const LINKS = [
  { how: "link automatically when the email matches", id: "email" },
  { how: "link when the IdP says email_verified", id: "verified" },
  { how: "link when an IdP trusted for that email verified it", id: "trusted" },
  { how: "always make the person sign in to the existing account first", id: "prove" },
] as const;
export type Link = (typeof LINKS)[number];

export function linkPolicy(cs: Claim[], l: Link) {
  let takeovers = 0;
  let prompts = 0;
  let duplicates = 0;
  for (const c of cs) {
    const auto = l.id === "email" || (l.id === "verified" && c.verified) || (l.id === "trusted" && c.verified && c.trusted);
    if (auto) {
      if (c.attacker) takeovers++;
      continue;
    }
    if (c.attacker) continue;
    prompts++;
    if (c.drops) duplicates++;
  }
  return { takeovers, prompts, duplicates };
}

type IdClaims = { iss: string; aud: string | string[]; exp: number; iat: number; nonce?: string; azp?: string };
type Expect = { iss: string; clientId: string; nonce: string; now: number; skew: number; maxAge: number; trusted?: string[] };

export function checkIdToken(c: IdClaims, e: Expect) {
  const problems: string[] = [];
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  const allowed = [e.clientId, ...(e.trusted ?? [])];
  if (c.iss !== e.iss) problems.push("issuer");
  if (!aud.includes(e.clientId) || aud.some((a) => !allowed.includes(a))) problems.push("audience");
  if ((c.azp !== undefined && c.azp !== e.clientId) || (aud.length > 1 && c.azp === undefined)) problems.push("authorized party");
  if (e.now >= c.exp + e.skew) problems.push("expired");
  if (c.iat > e.now + e.skew) problems.push("issued in the future");
  if (c.iat < e.now - e.maxAge) problems.push("too old");
  if (c.nonce !== e.nonce) problems.push("nonce");
  return problems;
}

type Assertion = { iss: string; sub: string; email?: string; email_verified?: boolean };
type Account = { id: string; email: string; links: { iss: string; sub: string }[] };

export function linkAction(a: Assertion, accounts: Account[], trusted: string[]) {
  const known = accounts.find((acc) => acc.links.some((l) => l.iss === a.iss && l.sub === a.sub));
  if (known) return { action: "sign in", account: known.id };
  const email = a.email?.trim().toLowerCase();
  const match = email ? accounts.find((acc) => acc.email.trim().toLowerCase() === email) : undefined;
  if (!match) return { action: "create" };
  return { action: a.email_verified === true && trusted.includes(a.iss) ? "link" : "prove ownership", account: match.id };
}
