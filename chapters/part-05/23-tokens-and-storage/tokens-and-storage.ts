/**
 * Threat-model simulation: XSS reading localStorage vs httpOnly cookies.
 */

import type { Rng } from "../../../lib/rng.js";
export type Cookie = {
  name: string;
  value: string;
  httpOnly: boolean;
  secure?: boolean;
  sameSite?: "Strict" | "Lax" | "None";
};

export type BrowserStorageModel = {
  localStorageSet(key: string, value: string): void;
  localStorageGet(key: string): string | null;
  setCookie(cookie: Cookie): void;
  /** Models document.cookie — cannot read httpOnly */
  documentCookie(): string;
  /** Attacker script running in page JS */
  xssExfiltrate(keys: string[]): { localStorage: Record<string, string>; cookies: string };
};

export function createBrowserStorage(): BrowserStorageModel {
  const local = new Map<string, string>();
  const cookies: Cookie[] = [];

  return {
    localStorageSet(key, value) {
      local.set(key, value);
    },
    localStorageGet(key) {
      return local.get(key) ?? null;
    },
    setCookie(cookie) {
      const i = cookies.findIndex((c) => c.name === cookie.name);
      if (i >= 0) cookies[i] = cookie;
      else cookies.push(cookie);
    },
    documentCookie() {
      return cookies
        .filter((c) => !c.httpOnly)
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");
    },
    xssExfiltrate(keys) {
      const stolen: Record<string, string> = {};
      for (const k of keys) {
        const v = local.get(k);
        if (v !== undefined) stolen[k] = v;
      }
      return {
        localStorage: stolen,
        cookies: cookies
          .filter((c) => !c.httpOnly)
          .map((c) => `${c.name}=${c.value}`)
          .join("; "),
      };
    },
  };
}

export function httpOnlyBlocksJsAccess(
  storage: BrowserStorageModel,
  cookieName: string,
): boolean {
  const jar = storage.documentCookie();
  return !jar.split("; ").some((p) => p.startsWith(`${cookieName}=`));
}

export const SCHEMES = [
  { how: "JWT in localStorage, valid 24 h, no revocation", scriptH: 24, diskH: 24, revocable: false, signInDays: 1 },
  { how: "15-minute token in memory, 30-day refresh token in an HttpOnly cookie", scriptH: 0.25, diskH: 720, revocable: true, signInDays: 30 },
  { how: "HttpOnly session cookie, 30 days, revocable on the server", scriptH: 0, diskH: 720, revocable: true, signInDays: 30 },
  { how: "BFF session in a __Host- cookie, 8 h, revocable", scriptH: 0, diskH: 8, revocable: true, signInDays: 1 },
] as const;
export type Scheme = (typeof SCHEMES)[number];
export type Incident = { u: number; detectH: number };

// A credential is stolen at a random point in its life; it is revoked when the theft is noticed, about 12 h later on average.
export function incidents(rng: Rng, n: number): Incident[] {
  return Array.from({ length: n }, () => ({ u: rng.next(), detectH: -Math.log(1 - rng.next()) * 12 }));
}

export function theftHours(xs: Incident[], s: Scheme) {
  const use = (lifeH: number, x: Incident) => {
    const left = (1 - x.u) * lifeH;
    return s.revocable ? Math.min(left, x.detectH) : left;
  };
  const mean = (f: (x: Incident) => number) => Math.round((xs.reduce((a, x) => a + f(x), 0) / xs.length) * 10) / 10;
  return {
    signIns: s.signInDays <= 1 ? 22 : Math.ceil(30 / s.signInDays),
    xssH: mean((x) => use(s.scriptH, x)),
    diskH: mean((x) => use(s.diskH, x)),
  };
}

export function createRefreshRotator(initial: { refresh: string; access: string }) {
  let current = { ...initial };
  let seq = 1;
  const retired = new Set<string>();
  let revoked = false;
  return {
    get current() {
      return { ...current };
    },
    rotate() {
      retired.add(current.refresh);
      seq++;
      current = { refresh: `${initial.refresh}~${seq}`, access: `${initial.access}~${seq}` };
      return { ...current };
    },
    useRefresh(token: string): boolean {
      if (retired.has(token)) revoked = true;
      return !revoked && token === current.refresh;
    },
  };
}

export function createCsrfGuard(opts: { sameSite: "Strict" | "Lax" | "None" }) {
  let session: string | null = null;
  let csrf: string | null = null;
  return {
    setSessionCookie(value: string) {
      session = value;
    },
    setCsrfCookie(value: string) {
      csrf = value;
    },
    validatePost(req: { csrfHeader?: string; site: "same" | "cross" }): boolean {
      const cookiesSent = req.site === "same" || opts.sameSite === "None";
      if (!cookiesSent || session === null || csrf === null) return false;
      return req.csrfHeader === csrf;
    },
  };
}
