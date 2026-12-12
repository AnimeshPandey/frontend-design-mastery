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

export function xssAftermath(rng: Rng, storage: Storage, incidents: number) {
  const ACCESS_MIN = 15;
  let exfiltrated = 0;
  let attackerMinutes = 0;
  for (let i = 0; i < incidents; i++) {
    const tabOpenAfter = rng.int(0, 240);
    if (storage === "backend-for-frontend, HttpOnly session cookie") continue;
    exfiltrated++;
    if (storage === "localStorage, refresh token lasts 30 days") {
      attackerMinutes += 30 * 24 * 60;
      continue;
    }
    const sessionLeft = rng.int(60, 24 * 60);
    const nextLegitRefresh = rng.int(1, ACCESS_MIN);
    attackerMinutes += tabOpenAfter >= nextLegitRefresh ? nextLegitRefresh + ACCESS_MIN : sessionLeft;
  }
  return { exfiltrated, meanHours: attackerMinutes / incidents / 60 };
}
