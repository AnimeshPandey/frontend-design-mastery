import { createHash, createHmac } from "node:crypto";
import type { Rng } from "../../../lib/rng.js";

export const RP_ID = "example.com";
export const ORIGIN = "https://example.com";
export const PHISH_ORIGIN = "https://example-login.com";

export const sha = (s: string) => createHash("sha256").update(s).digest("base64url");
export const signAssertion = (secret: string, rpIdHash: string, clientData: string, count: number) =>
  createHmac("sha256", secret).update(`${rpIdHash}.${sha(clientData)}.${count}`).digest("base64url");

export function rpIdAllowed(rpId: string, origin: string): boolean {
  const host = new URL(origin).hostname;
  return host === rpId || host.endsWith(`.${rpId}`);
}

export type Assertion = { credentialId: string; clientData: string; rpIdHash: string; signCount: number; signature: string };

export function createAuthenticator(secret: string, credentialId: string, rpId: string) {
  let signCount = 0;
  return {
    get(requestRpId: string, challenge: string, pageOrigin: string): Assertion | null {
      if (!rpIdAllowed(requestRpId, pageOrigin) || requestRpId !== rpId) return null;
      const clientData = JSON.stringify({ type: "webauthn.get", challenge, origin: pageOrigin });
      const rpIdHash = sha(rpId);
      signCount++;
      return { credentialId, clientData, rpIdHash, signCount, signature: signAssertion(secret, rpIdHash, clientData, signCount) };
    },
  };
}

export type ChallengePolicy = "signature only" | "challenge checked, reusable, no expiry" | "single-use challenge, 5-minute TTL";

export type OriginCheck = { rpId: string; allowed: "any subdomain" | readonly string[] };

export function createServer(secret: string, policy: ChallengePolicy, check: OriginCheck = { rpId: RP_ID, allowed: [ORIGIN] }) {
  const issued = new Map<string, { at: number; used: boolean }>();
  let n = 0;
  return {
    challenge(now: number) {
      const c = `challenge-${++n}`;
      issued.set(c, { at: now, used: false });
      return c;
    },
    verify(a: Assertion, now: number): boolean {
      const data = JSON.parse(a.clientData) as { type: string; challenge: string; origin: string };
      const originOk = check.allowed === "any subdomain" ? data.origin.startsWith("https://") && rpIdAllowed(check.rpId, data.origin) : check.allowed.includes(data.origin);
      if (data.type !== "webauthn.get" || !originOk || a.rpIdHash !== sha(check.rpId)) return false;
      if (signAssertion(secret, a.rpIdHash, a.clientData, a.signCount) !== a.signature) return false;
      if (policy === "signature only") return true;
      const c = issued.get(data.challenge);
      if (!c) return false;
      if (policy === "single-use challenge, 5-minute TTL") {
        if (c.used || now - c.at > 300) return false;
        c.used = true;
      }
      return true;
    },
  };
}

export type Factor = "password" | "password and one-time code" | "passkey";

export function phishing(rng: Rng, users: number, factor: Factor) {
  let visited = 0;
  let entered = 0;
  let takenOver = 0;
  for (let i = 0; i < users; i++) {
    const [visits, types, relaySeconds, codeSecondsLeft] = [rng.next(), rng.next(), rng.int(2, 45), rng.int(1, 30)];
    if (visits >= 0.12) continue;
    visited++;
    if (factor === "passkey") {
      const server = createServer(`secret-${i}`, "single-use challenge, 5-minute TTL");
      const auth = createAuthenticator(`secret-${i}`, `cred-${i}`, RP_ID);
      const relayed = server.challenge(0);
      const a = auth.get(RP_ID, relayed, PHISH_ORIGIN) ?? auth.get(new URL(PHISH_ORIGIN).hostname, relayed, PHISH_ORIGIN);
      if (a) entered++;
      if (a && server.verify(a, 1)) takenOver++;
      continue;
    }
    if (types >= 0.6) continue;
    entered++;
    if (factor === "password" || relaySeconds <= codeSecondsLeft + 30) takenOver++;
  }
  return { visited, entered, takenOver };
}

export function replays(rng: Rng, policy: ChallengePolicy, signIns: number, replayed: number) {
  const server = createServer("secret", policy);
  const auth = createAuthenticator("secret", "cred-1", RP_ID);
  const log: { a: Assertion; at: number }[] = [];
  let stale = 0;
  let staleAccepted = 0;
  for (let i = 0; i < signIns; i++) {
    const issuedAt = i * 600;
    const ch = server.challenge(issuedAt);
    const late = rng.next() < 0.1;
    const at = issuedAt + (late ? rng.int(600, 3_600) : rng.int(2, 60));
    const a = auth.get(RP_ID, ch, ORIGIN)!;
    const ok = server.verify(a, at);
    if (late) {
      stale++;
      if (ok) staleAccepted++;
    }
    log.push({ a, at });
  }
  let replayAccepted = 0;
  for (let r = 0; r < replayed; r++) {
    const { a, at } = log[rng.int(0, log.length - 1)]!;
    if (server.verify(a, at + rng.int(1, 86_400))) replayAccepted++;
  }
  return { stale, staleAccepted, replayAccepted };
}

export function createChallengeStore({ ttl, maxPerSession }: { ttl: number; maxPerSession: number }) {
  const sessions = new Map<string, { c: string; at: number }[]>();
  let n = 0;
  return {
    issue(session: string, now: number) {
      // ponytail: counter ids keep the demo deterministic; use 16+ random bytes in production
      const c = sha(`${session}:${++n}`);
      sessions.set(session, [...(sessions.get(session) ?? []), { c, at: now }].slice(-maxPerSession));
      return c;
    },
    consume(session: string, challenge: string, now: number): boolean {
      const list = sessions.get(session) ?? [];
      const i = list.findIndex((e) => e.c === challenge);
      if (i < 0) return false;
      const [e] = list.splice(i, 1);
      return now - e!.at <= ttl;
    },
  };
}

export function createCredentialRegistry() {
  const creds = new Map<string, { user: string; secret: string; count: number }>();
  return {
    register(user: string, credentialId: string, secret: string) {
      creds.set(credentialId, { user, secret, count: 0 });
    },
    verify(user: string, a: Assertion) {
      const c = creds.get(a.credentialId);
      if (!c) return "unknown credential";
      if (c.user !== user) return "wrong user";
      if (signAssertion(c.secret, a.rpIdHash, a.clientData, a.signCount) !== a.signature) return "bad signature";
      if ((a.signCount !== 0 || c.count !== 0) && a.signCount <= c.count) return "counter did not increase";
      c.count = a.signCount;
      return "ok";
    },
  };
}


export const TAKEN_OVER = "https://promo.example.com";
const [WWW, APP, SHOP] = ["https://www.example.com", "https://app.example.com", "https://shop.example.com"] as const;
export const SIGN_IN_HOSTS = [
  { origin: ORIGIN, share: 0.45 },
  { origin: WWW, share: 0.2 },
  { origin: APP, share: 0.3 },
  { origin: SHOP, share: 0.05 },
] as const;

export function signInOrigins(rng: Rng, n: number): string[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    let acc = 0;
    return SIGN_IN_HOSTS.find((h) => r < (acc += h.share))?.origin ?? SHOP;
  });
}

export const ORIGIN_CHECKS = [
  { how: "example.com; any https subdomain", rpId: RP_ID, allowed: "any subdomain" },
  { how: "example.com; exactly https://example.com", rpId: RP_ID, allowed: [ORIGIN] },
  { how: "example.com; list written before shop launched", rpId: RP_ID, allowed: [ORIGIN, WWW, APP] },
  { how: "example.com; list of every sign-in host", rpId: RP_ID, allowed: [ORIGIN, WWW, APP, SHOP] },
  { how: "login.example.com; sign-in redirects there", rpId: "login.example.com", allowed: ["https://login.example.com"] },
] as const satisfies readonly (OriginCheck & { how: string })[];

// The browser lets a taken-over subdomain use the parent RP ID; only the origin check is left.
export function subdomainPhish(approved: number, origins: readonly string[], check: OriginCheck) {
  let accepted = 0;
  for (let i = 0; i < approved; i++) {
    const server = createServer(`secret-${i}`, "single-use challenge, 5-minute TTL", check);
    const auth = createAuthenticator(`secret-${i}`, `cred-${i}`, check.rpId);
    const relayed = server.challenge(0);
    const a = auth.get(check.rpId, relayed, TAKEN_OVER) ?? auth.get(RP_ID, relayed, TAKEN_OVER);
    if (a && server.verify(a, 1)) accepted++;
  }
  const server = createServer("secret", "single-use challenge, 5-minute TTL", check);
  const auth = createAuthenticator("secret", "cred", check.rpId);
  let refused = 0;
  let redirects = 0;
  origins.forEach((o, i) => {
    const page = rpIdAllowed(check.rpId, o) ? o : `https://${check.rpId}`;
    if (page !== o) redirects++;
    if (!server.verify(auth.get(check.rpId, server.challenge(i), page)!, i + 1)) refused++;
  });
  return { accepted, refused, redirects };
}
