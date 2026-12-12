import type { Rng } from "../../../lib/rng.js";

export type Attempt = { valid: boolean; known: boolean; emailOwned: boolean };

// One day of a combo list through residential proxies: 1% of pairs work here, 80% of those passwords are in public breach lists.
export function attempts(rng: Rng, n: number): Attempt[] {
  return Array.from({ length: n }, () => ({ valid: rng.next() < 0.01, known: rng.next() < 0.8, emailOwned: rng.next() < 0.03 }));
}

export type Person = { failures: number; sharedIp: boolean; breached: boolean; newDevice: boolean };

export function people(rng: Rng, n: number): Person[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return { failures: r < 0.002 ? 5 : r < 0.08 ? 1 : 0, sharedIp: rng.next() < 0.01, breached: rng.next() < 0.12, newDevice: rng.next() < 0.06 };
  });
}

export const STUFFING = [
  { how: "no defense", lockout: false, perIp: false, breached: false, stepUp: false },
  { how: "lock an account after 5 failures", lockout: true, perIp: false, breached: false, stepUp: false },
  { how: "limit failed sign-ins per IP address", lockout: false, perIp: true, breached: false, stepUp: false },
  { how: "refuse passwords found in breach lists and force a reset", lockout: false, perIp: false, breached: true, stepUp: false },
  { how: "plus a step-up when a correct password comes from a new device", lockout: false, perIp: false, breached: true, stepUp: true },
] as const;
export type Stuffing = (typeof STUFFING)[number];

// Each proxy address sends about 10 attempts a day and each account is tried once, so neither limit trips for the attacker.
export function stuffing(as: Attempt[], ps: Person[], s: Stuffing) {
  let taken = 0;
  for (const a of as) {
    if (!a.valid) continue;
    if (s.breached && a.known) continue;
    if (s.stepUp && !a.emailOwned) continue;
    taken++;
  }
  let refused = 0;
  let resets = 0;
  let prompts = 0;
  for (const p of ps) {
    if ((s.lockout && p.failures >= 5) || (s.perIp && p.sharedIp)) refused++;
    if (s.breached && p.breached) resets++;
    if (s.stepUp && p.newDevice) prompts++;
  }
  return { taken, refused, resets, prompts };
}

const normal = (rng: Rng) => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());

export const ENUMERATION = [
  { how: "say whether the account exists", mode: "message" },
  { how: "one message, but hash the password only for real accounts", mode: "timing" },
  { how: "one message and a hash every time, sign-up says the email is taken", mode: "signup" },
  { how: "sign-up also answers the same and emails the address", mode: "none" },
] as const;
export type Enumeration = (typeof ENUMERATION)[number];

// The attacker averages 3 sign-in timings per email; hashing adds 80 ms, the network adds 40 ms of noise.
export function enumerate(rng: Rng, emails: number, s: Enumeration) {
  let found = 0;
  let wrong = 0;
  for (let i = 0; i < emails; i++) {
    const exists = rng.next() < 0.2;
    let guess = false;
    if (s.mode === "message" || s.mode === "signup") guess = exists;
    if (s.mode === "timing") {
      let t = 0;
      for (let k = 0; k < 3; k++) t += 120 + (exists ? 80 : 0) + 40 * normal(rng);
      guess = t / 3 > 160;
    }
    if (guess && exists) found++;
    if (guess && !exists) wrong++;
  }
  return { found, wrong };
}

export type Signup = { bot: boolean; assistive: boolean; flagged: boolean; token: boolean; passes: boolean; ages: boolean };

export function signups(rng: Rng, bots: number, real: number): Signup[] {
  const make = (bot: boolean): Signup => {
    const assistive = !bot && rng.next() < 0.04;
    return {
      bot,
      assistive,
      flagged: rng.next() < (bot ? 0.8 : 0.05),
      token: rng.next() < (bot ? 0.02 : 0.4),
      passes: rng.next() < (bot ? 0.4 : assistive ? 0.6 : 0.92),
      ages: rng.next() < 0.1,
    };
  };
  return [...Array.from({ length: bots }, () => make(true)), ...Array.from({ length: real }, () => make(false))];
}

export const CHALLENGES = [
  { how: "no challenge", mode: "none" },
  { how: "a visual puzzle with an audio fallback for everyone", mode: "puzzle" },
  { how: "a risk score, and the puzzle for risky sign-ups", mode: "risk-puzzle" },
  { how: "a risk score, and limited new accounts instead of a puzzle", mode: "risk-limit" },
  { how: "plus skip the score for browsers presenting a trust token", mode: "token-limit" },
] as const;
export type Challenge = (typeof CHALLENGES)[number];

export function challenge(ss: Signup[], c: Challenge) {
  let abuse = 0;
  let blocked = 0;
  let assistiveBlocked = 0;
  let friction = 0;
  for (const s of ss) {
    const flagged = c.mode === "puzzle" || (c.mode !== "none" && s.flagged && !(c.mode === "token-limit" && s.token));
    const puzzle = flagged && (c.mode === "puzzle" || c.mode === "risk-puzzle");
    const limited = flagged && !puzzle;
    if (s.bot) {
      if (puzzle ? s.passes : limited ? s.ages : true) abuse++;
      continue;
    }
    if (flagged) friction++;
    if (puzzle && !s.passes) {
      blocked++;
      if (s.assistive) assistiveBlocked++;
    }
  }
  return { abuse, blocked, assistiveBlocked, friction };
}

import { createHash } from "node:crypto";

export async function pwnedCount(password: string, fetchRange: (prefix: string) => Promise<string>) {
  const hash = createHash("sha1").update(password).digest("hex").toUpperCase();
  const body = await fetchRange(hash.slice(0, 5));
  for (const line of body.split(/\r?\n/)) {
    const [suffix, count] = line.trim().split(":");
    if (suffix?.toUpperCase() === hash.slice(5)) return Number(count) || 0;
  }
  return 0;
}

export function createLoginLimiter(opts: { perAccount: number; perIp: number; windowMs: number }) {
  const accounts = new Map<string, number[]>();
  const ips = new Map<string, number[]>();
  const recent = (m: Map<string, number[]>, k: string, now: number) => (m.get(k) ?? []).filter((t) => t > now - opts.windowMs).length;
  return {
    check(account: string, ip: string, now: number) {
      if (recent(ips, ip, now) >= opts.perIp) return "deny";
      if (recent(accounts, account, now) >= opts.perAccount) return "challenge";
      return "allow";
    },
    record(account: string, ip: string, ok: boolean, now: number) {
      if (ok) {
        accounts.delete(account);
        return;
      }
      for (const [m, k] of [[accounts, account], [ips, ip]] as const) m.set(k, [...(m.get(k) ?? []), now]);
    },
  };
}
