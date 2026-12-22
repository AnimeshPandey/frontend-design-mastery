import { createHash } from "node:crypto";
import type { Rng } from "../../../lib/rng.js";

export const s256 = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

export function randomString(rng: Rng, length = 43): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  return Array.from({ length }, () => chars[rng.int(0, chars.length - 1)]).join("");
}

export function createAuthServer() {
  const codes = new Map<string, { account: string; challenge?: string; used: boolean }>();
  let n = 0;
  return {
    authorize(account: string, challenge?: string) {
      const code = `code-${++n}`;
      codes.set(code, { account, challenge, used: false });
      return code;
    },
    token(code: string, verifier?: string): string | null {
      const c = codes.get(code);
      if (!c || c.used) return null;
      if (c.challenge !== undefined && (verifier === undefined || s256(verifier) !== c.challenge)) return null;
      c.used = true;
      return c.account;
    },
  };
}

export type Client = { pkce: boolean; state: boolean };

export function signIns(rng: Rng, client: Client, flows: number, pIntercept: number, pForged: number) {
  const as = createAuthServer();
  let intercepted = 0;
  let attackerRedeemed = 0;
  let forged = 0;
  let forgedAccepted = 0;
  for (let i = 0; i < flows; i++) {
    const verifier = randomString(rng);
    const state = randomString(rng, 16);
    const code = as.authorize(`user-${i}`, client.pkce ? s256(verifier) : undefined);
    if (rng.next() < pIntercept) {
      intercepted++;
      if (as.token(code) !== null) attackerRedeemed++;
      continue;
    }
    if (rng.next() < pForged) {
      forged++;
      const attackerCode = as.authorize("attacker", client.pkce ? s256("attacker-verifier") : undefined);
      const callbackState = randomString(rng, 16);
      const stateOk = !client.state || callbackState === state;
      if (stateOk && as.token(attackerCode, client.pkce ? verifier : undefined) === "attacker") forgedAccepted++;
      continue;
    }
    as.token(code, verifier);
  }
  return { intercepted, attackerRedeemed, forged, forgedAccepted };
}

export type Storage = "localStorage, refresh token lasts 30 days" | "memory, rotating refresh token, 24 h limit" | "backend-for-frontend, HttpOnly session cookie";

export const ACCESS_MIN = 15;
export const LOCAL_REFRESH_MIN = 30 * 24 * 60;
export const FAMILY_LIMIT_MIN = 24 * 60;

export function xssAftermath(rng: Rng, storage: Storage, incidents: number) {
  let exfiltrated = 0;
  let attackerMinutes = 0;
  for (let i = 0; i < incidents; i++) {
    const tabOpenAfter = rng.int(0, 240);
    if (storage === "backend-for-frontend, HttpOnly session cookie") continue;
    exfiltrated++;
    if (storage === "localStorage, refresh token lasts 30 days") {
      attackerMinutes += LOCAL_REFRESH_MIN;
      continue;
    }
    const sessionLeft = rng.int(60, FAMILY_LIMIT_MIN);
    const nextLegitRefresh = rng.int(1, ACCESS_MIN);
    attackerMinutes += tabOpenAfter >= nextLegitRefresh ? nextLegitRefresh + ACCESS_MIN : sessionLeft;
  }
  return { exfiltrated, meanHours: attackerMinutes / incidents / 60 };
}

export function verifyPkce(stored: { challenge: string; method: string }, verifier: string | undefined): boolean {
  if (stored.method !== "S256" || verifier === undefined) return false;
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  return s256(verifier) === stored.challenge;
}

export function createRefreshStore({ maxLifetime }: { maxLifetime: number }) {
  type Family = { user: string; start: number; latest: string; revoked: boolean };
  const families: Family[] = [];
  const tokens = new Map<string, Family>();
  let n = 0;
  const mint = (f: Family) => {
    const t = `rt-${++n}-${f.user}`;
    tokens.set(t, f);
    f.latest = t;
    return t;
  };
  return {
    issue(user: string, now: number) {
      const f: Family = { user, start: now, latest: "", revoked: false };
      families.push(f);
      return mint(f);
    },
    refresh(token: string, now: number): string | null {
      const f = tokens.get(token);
      if (!f || f.revoked || now - f.start > maxLifetime) return null;
      if (token !== f.latest) {
        f.revoked = true;
        return null;
      }
      return mint(f);
    },
    revoke(token: string) {
      const f = tokens.get(token);
      if (f) f.revoked = true;
    },
  };
}


export const SILENT_SIGN_IN = [
  { how: "localStorage, refresh token lasts 30 days", kind: "localStorage" },
  { how: "memory, rotating refresh token, 24 h limit", kind: "rotating" },
  { how: "memory, rotating, DPoP key the script cannot export", kind: "dpop" },
  { how: "token-mediating backend, access token in the page", kind: "mediating" },
  { how: "backend-for-frontend, HttpOnly session cookie", kind: "bff" },
] as const;
export type SilentSignIn = (typeof SILENT_SIGN_IN)[number];

// The script's own flow starts a new token family, so rotation never sees a reuse.
export function silentSignIn(rng: Rng, client: SilentSignIn, incidents: number) {
  const confidential = client.kind === "mediating" || client.kind === "bff";
  const own = confidential ? 0 : client.kind === "localStorage" ? LOCAL_REFRESH_MIN : FAMILY_LIMIT_MIN;
  let copiedMinutes = 0;
  let bestMinutes = 0;
  for (let i = 0; i < incidents; i++) {
    const tabOpenAfter = rng.int(0, 240);
    let copied = 0;
    if (client.kind === "localStorage") copied = LOCAL_REFRESH_MIN;
    if (client.kind === "rotating") {
      const sessionLeft = rng.int(60, FAMILY_LIMIT_MIN);
      const nextLegitRefresh = rng.int(1, ACCESS_MIN);
      copied = tabOpenAfter >= nextLegitRefresh ? nextLegitRefresh + ACCESS_MIN : sessionLeft;
    }
    if (client.kind === "mediating") copied = rng.int(1, ACCESS_MIN);
    copiedMinutes += copied;
    bestMinutes += Math.max(copied, own);
  }
  return { ownTokens: confidential ? 0 : incidents, copiedHours: copiedMinutes / incidents / 60, signInHours: bestMinutes / incidents / 60 };
}
